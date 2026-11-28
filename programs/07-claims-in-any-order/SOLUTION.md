# Solution: Claims in any order

## Cumulative totals commute

The oracle signs `(device, cumulative_total)`. If 10 tokens and then 30 tokens arrive, the program pays 10 and then 20. If 30 arrives first, it pays 30 and then ignores the older total of 10. Both orders leave `paid = 30` and the owner's balance increased by 30. Repeating 30 also pays zero the second time.

## What claim compares

The account constraint requires the canonical instructions sysvar address before the handler reads it. `load_instruction_at_checked(0, ...)` then loads the preceding Ed25519 instruction through Solana's checked sysvar API. The parsed signer must equal `config.oracle`, and the signed message must equal the device key plus the requested cumulative total. A negative test supplies a valid signature from the configured oracle with a random instructions account and confirms the claim fails without changing tokens or `paid`. After those signature checks, claim compares the total with `device.paid`: a larger total pays the difference and advances `paid`; an equal or smaller total returns without a transfer or state change.

## Why no nonce is needed

A delta message means “pay this amount more.” For example, if the oracle signs `(device, +10)`, the first submission transfers 10. If the same signed message is submitted again, a delta-based handler that simply transfers the signed amount transfers another 10: the owner has received 20 even though the oracle authorized only one additional 10-token payment. Without a nonce or a record of used messages, the program has no way to distinguish that replay from a new +10 payment.

This program instead interprets the signed value as a cumulative total: “the owner should have received 10 in total.” The first `(device, total=10)` claim transfers 10 and stores `paid = 10`; replaying those exact signed bytes finds `total <= paid` and transfers zero. A later `(device, total=30)` transfers only 20. This monotonic `paid` total makes old and repeated claims harmless and also lets totals arrive out of order, so neither a nonce nor a message-history list is needed.

A nonce can reject an already-seen message, but it also forces messages into sequence: if message 2 arrives before message 1, message 2 may be rejected. A nonce alone does not express the total amount already paid. The `paid` field records that economic total directly.

## Boundary of oracle consent

The oracle consents to one device's cumulative total. A claimant cannot redirect payment because the device PDA fixes the owner and the owner token account must belong to that owner. Claim cannot pay more than the signed total, and the difference is bounded by the current paid state. The vault PDA remains the transfer authority.
