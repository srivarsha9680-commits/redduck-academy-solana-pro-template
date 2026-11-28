# Solution: Proposal that anyone can execute

## Why execution is permissionless

Execution needs no admin or member signature once the stored proposal reaches its threshold. The executor cannot choose a different action: the proposal PDA stores the target program, data, and ordered account metas. The handler checks every supplied account's key and writability, requires the target program account to match and be executable, and only permits a stored signer meta for the vault PDA. The success test generates a new keypair inside the test, confirms it is absent from the member list and has no pre-existing account, funds it for fees, and uses it to trigger the approved transfer.

## What the vault signs

The vault PDA signs only the CPI described by the proposal account, through `invoke_signed` with the vault seeds. The CPI instruction uses the stored program ID, data, and metas. Any attempted change to the remaining-account list is rejected before invocation. The proposal also has to be unexpired, approved to threshold, and not already executed. The executed flag is set only after the CPI succeeds; a failed CPI rolls the transaction back.

## What still requires member consent

Creating a proposal requires a member signature. Each approval requires a distinct member signature, and `approve` checks membership and duplicate approval. The threshold is fixed in the config PDA at initialization. The executor has no role or special authority after those checks.

## Cancellation and expiry

Before expiry, the proposer or any member can cancel an unexecuted proposal. Once its expiration time passes, anyone can close it. The account closes to the caller, returning its rent to the wallet paying for cleanup. An executed proposal cannot be cancelled, and an expired proposal cannot be executed.
