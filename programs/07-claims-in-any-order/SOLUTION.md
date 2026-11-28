# Solution: Claims in any order

## Cumulative totals commute

The oracle signs `(device, cumulative_total)`. If 10 tokens and then 30 tokens arrive, the program pays 10 and then 20. If 30 arrives first, it pays 30 and then ignores the older total of 10. Both orders leave `paid = 30` and the owner's balance increased by 30. Repeating 30 also pays zero the second time.

## What claim compares

The Ed25519 instruction must be the preceding instruction from the canonical instructions sysvar, its signer must equal the oracle in the config PDA, and its message must equal the device key plus the requested total. After signature validation, claim compares that total only with `device.paid`. A larger total pays the difference and advances `paid`; an equal or smaller total returns without a transfer or state change.

## Why no nonce is needed

A nonce ordered valid messages but prevented out-of-order delivery: if message 2 arrived before message 1, message 2 was rejected. It also only remembered sequence position, not the cumulative amount already paid. Simply removing the nonce while keeping delta messages would let the same signed `(device, 10)` claim be submitted repeatedly and pay 10 each time. The monotonic `paid` value instead tracks the economic total: old and repeated cumulative totals cannot increase it or pay again, and no nonce or message-history list is needed.

## Boundary of oracle consent

The oracle consents to one device's cumulative total. A claimant cannot redirect payment because the device PDA fixes the owner and the owner token account must belong to that owner. Claim cannot pay more than the signed total, and the difference is bounded by the current paid state. The vault PDA remains the transfer authority.
