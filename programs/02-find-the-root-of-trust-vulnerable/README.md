# Vulnerable vault test fixture

This crate preserves the original `02-find-the-root-of-trust` program from commit `a04fa12` under a separate program ID. The challenge test builds and runs it in Bankrun to prove the exploit before testing the fixed program. It exists only as a regression fixture; the deployable challenge program remains `oracle_vault`.
