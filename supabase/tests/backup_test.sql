-- Throwaway test DB only: daily player backups and one-player restore (20270103000000_backups.sql).
begin;
do $$
declare o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); r jsonb; b bigint; pp bigint; rev0 bigint; i int;
begin
 insert into auth.users(id) values(o),(p);
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true); perform public.game_load();
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true); perform public.game_load();
 select public_id into pp from public.player_profiles where user_id=p;
 -- p has coins, a pet (equipped), seeds and a Jeti fish when the backup is taken
 perform private.add_coins(p, 500, 'harvest', null);
 insert into public.player_pets(user_id, pet_id, shiny) values (p, 'banana-monkey', true) returning id into i;
 update public.player_state set equipped_pet=i, rolls=42 where user_id=p;
 insert into public.player_seeds(user_id, fruit_id, mutation, count) values (p, 'durian', 'void', 3)
   on conflict (user_id, fruit_id, mutation) do update set count=3;
 insert into private.jetty_player(uid) values (p) on conflict do nothing;
 insert into private.jetty_bag(uid,item,qty,best,worth) values (p,5,2,90,4);
 b:=private.take_backup('auto');
 assert (select players from private.backups where id=b)>=2 and (select bytes from private.backups where id=b)>0;
 -- then the garden is damaged (a bug or an exploit)
 delete from public.player_pets where user_id=p;
 delete from public.player_seeds where user_id=p;
 delete from private.jetty_bag where uid=p;
 perform private.add_coins(p, -400, 'sell_seeds', null);
 update public.player_state set rolls=1 where user_id=p;
 select revision into rev0 from public.player_state where user_id=p;
 -- players cannot use the backup tools
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 assert public.admin('backups')->>'error' is not null;
 assert public.admin('restore', jsonb_build_object('publicId',pp,'backup',b))->>'error' is not null;
 -- the owner restores p from the backup
 insert into private.admins(user_id) values (o);
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 r:=public.admin('backups');
 assert jsonb_array_length(r->'rows')>=1 and (r->>'dbBytes')::bigint>0, r::text;
 r:=public.admin('backup_player', jsonb_build_object('publicId',pp));
 assert r#>>'{rows,0,coins}'='500', r::text;
 r:=public.admin('restore', jsonb_build_object('publicId',pp,'backup',b));
 assert r->>'ok'='true' and r->>'coins'='500', r::text;
 assert (select count(*) from public.player_pets where user_id=p and shiny)=1;
 assert (select equipped_pet from public.player_state where user_id=p)=i;
 assert (select count from public.player_seeds where user_id=p and fruit_id='durian' and mutation='void')=3;
 assert (select qty from private.jetty_bag where uid=p and item=5)=2;
 assert (select rolls from public.player_state where user_id=p)=42 and (select revision from public.player_state where user_id=p)>rev0;
 assert (select delta from public.coin_transactions where user_id=p and reason='admin_restore')=400
    and (select admin_grant from public.coin_transactions where user_id=p and reason='admin_restore');
 assert exists (select 1 from private.moderation_log where action='restore' and target_id=p);
 -- the game still loads and plays for p after the restore
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 assert (public.game_load()#>>'{state,coins}')::bigint=500;
 -- manual backup (once per 5 minutes), download, retention
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 assert public.admin('backup_now')->>'ok'='true';
 assert public.admin('backup_now')->>'error' is not null;
 r:=public.admin('backup_download', jsonb_build_object('backup',b));
 assert jsonb_array_length(r->'players')>=2 and r->>'game'='FRUIT MY';
 for i in 1..9 loop perform private.take_backup('auto'); end loop;
 assert (select count(*) from private.backups where kind='auto')=7;
 raise notice 'ok - backups: daily copy, owner-only tools, one-player restore (pets, seeds, Jeti, coins via ledger), download, keep 7';
end $$;
rollback;
