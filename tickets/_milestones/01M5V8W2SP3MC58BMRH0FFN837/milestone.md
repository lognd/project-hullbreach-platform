+++
id = "01M5V8W2SP3MC58BMRH0FFN837"
version = "0.1.0-demo"
goal = "Adopted release 0.1.0-demo"
state = "released"
epics = ["01M2H5T104B4HY0X1B5KX80SJ7", "01M2H5T10DT4023PZH1JHFEWQE", "01M2H5T10XRAQYXM52JKK4FTSQ"]
created = "2026-10-26T04:53:02Z"
updated = "2026-11-29T21:18:38Z"

[[criteria]]
text = "given a clean checkout, when the platform is started against a central database, then migrations apply, the readiness endpoint reports the database connected and the seed command loads the catalog and first admin"
bound = false

[[criteria]]
text = "given a new visitor, when they register, log in, view and edit their profile and log out, then every step succeeds against the API with the documented validation errors"
bound = false

[[criteria]]
text = "given the quality gate fails, when a pull request is opened, then merging is blocked until review and all checks pass"
bound = false
+++
