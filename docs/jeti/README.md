# Jeti Rimba — FRUIT MY

> **Status (2026-12-21): installed.** The reviewed SQL now lives in
> `supabase/migrations/20261229000000_jeti_rimba.sql` and is applied to Fruit My SG.
> Review changes: `private.rand()` instead of `random()`, a 120/min rate limit,
> request ids validated, test accounts left out of the ranking, and catches
> announced through `rare_finds` (kind `jetty`) so they show in global chat.
> The old `docs/jeti/jeti_rimba.sql` draft was removed so it cannot be applied by mistake.
> In the game the entry is the floating Memancing tile above the dock, with a loading
> screen (`play/v1/jeti/loader.js`).

## Demo

Serve the repository root with `python -m http.server 8000`. Open `/play/jeti.html`. The demo has a separate local save, coin balance and personal best. No account or network calls to Supabase. Use the back arrow to change farmer. Tap any Koleksi card to preview a reveal without granting it.

## Handoff for Claude

1. Review this branch against current main. Keep the existing login, original root site, previous Supabase project and ordinary fruit/egg pools unchanged.
2. Use only Fruit My SG (mlpqzcunxegueugcydkx). Confirm Phase 3 and announcements migrations are already present, including private.require_user, private.add_coins, private.is_banned and private.blocked_between. Check existing schema and migration history for conflicts. The proposed SQL is deliberately outside automatic migrations.
3. Review the coin economy and validate the SQL on a disposable database first. For tests load supabase/tests/supabase_stub.sql, supabase/migrations/*.sql in filename order, supabase/migrations/20261229000000_jeti_rimba.sql (already in the migrations folder), then supabase/tests/jetty_test.sql. Never run the stub or tests on live SG.
4. Apply only docs/jeti/jeti_rimba.sql once as a tracked migration to SG after review. Deploy the branch with its assets. The Jeti button appears only after a successful authenticated jetty('ready') response in /play/?online=1. The demo save is never imported.
5. Test a guest and a linked account, reload, sell once, confirm the garden balance, check blocked users and ranking, and verify rare notifications with two accounts. Verify existing rolls, tutorial and gardens. To disable the entry point remove the dynamic Jeti import in play/v1/src/main.js and redeploy. Keep saved data.

## Gameplay and provisional balancing

- Hold BALING and release to set distance. Hold TARIK to increase tension and release to decrease. Over at most five seconds keep 26 to 35 of 50 samples in the moving green zone (32% down to 14% of the bar). A full bar ends the fight immediately. Skip unlocks three seconds after the image appears. The server chooses the prize, times the cast, replays inputs and computes weight and price. Input samples are client provided, so review automation resistance before competitive launch.
- Fish probabilities by tier are 50%, 27%, 15%, 6%, 1.5%, 0.3%, 0.05%. Exclusive fruit 0.10% and pet 0.05%, each split 70/20/10 across Legendary, Mythic and Secret. All probabilities are per cast before skill checks. Weight units are hundredths of a kg. Fish sell for 1/2/4/8/24/60/150 coins per tier.
- Stable catalog IDs 0–23 are fish, 24–29 are permanent Jeti collectibles. The sale button sells all fish only. Personal records survive sale. Exclusive fruit and pet rewards are shown in Koleksi only. Garden planting, hatching and equipping are unchanged. No rod upgrades or mutations.
- Online rank shows each player's heaviest fish, top 20. Legendary+ announcements are toasts polled every 20 seconds. The demo shows personal records only. Auto Roll stops when entering the jetty.
