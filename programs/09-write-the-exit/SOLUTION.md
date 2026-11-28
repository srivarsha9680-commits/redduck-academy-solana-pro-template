# Solution: Write the exit

## Dependency 1: the ephemeral rollup

The product can still make sense without the rollup, although game updates would need to fit Solana's transaction and account limits. The rollup is useful when many moves must be processed between on-chain settlements; it is an execution layer, not the custodian of the pot. On-chain stakes remain in the vault. If the executor does not settle by the round deadline plus the 60-second refund delay, each player can call `refund` for their own entry. No executor signature is needed, and the player receives their original stake. The first refund marks the round as refunding, after which `settle` cannot pay the pot to a winner. If settlement wins the race first, `settled` blocks refunds. A stolen executor key can settle an ended round to a winner; members should choose the winner in their rollup state, and players still have the delayed refund exit when settlement does not occur.

Rounds run off-chain because the game may process many moves that would exceed Solana's per-transaction compute and account-lock limits if every move were an on-chain instruction. The rollup reduces those moves to a settlement, while the refund path preserves an on-chain exit when the executor fails.

## Dependency 2: the external DEX

The product still works without swaps because players can join using the game's token directly. The admin schedules a new executable venue in `config`; it becomes active only after the 60-second delay and a second confirmation call. Until activation, the current venue remains active. The delayed setting avoids a program upgrade and gives players time to stop using swaps if a venue change looks unsafe. A stolen admin key can schedule a malicious venue, but cannot activate it immediately; the delay also lets users exit unsettled rounds through refunds. The key could still activate the malicious venue after the delay, so the admin key should be held by a well-governed multisig and monitored.

## Dependency 3: the upgrade authority

This program can continue running without its upgrade service, so the service is not needed for normal settlement or refunds. Its exit is governance over the program upgrade authority: use a multisig with independent signers and a timelock before any upgrade. If the current 2-of-3 service is compromised, an attacker could replace the program and redirect or freeze funds; the in-program refund cannot protect users from arbitrary malicious upgrade code. A timelock and well-announced migration window give users time to withdraw or refund before an upgrade takes effect. The authority should be transferred only through the governance process, with a documented recovery plan if a signer is lost.

## Implemented exits

`refund` lets each player recover their own locked amount after the round deadline plus 60 seconds. `refund_started` and `settled` make settlement and refunds mutually exclusive. `change_dex` stores a pending executable program, waits 60 seconds, and requires a second admin call to activate that same address. `join_with_swap` uses the configured active venue instead of a compile-time constant.
