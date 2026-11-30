+++
id = "01M5WNATZSB3P011V8RFHGPA98"
version = "0.2.0-demo"
goal = "Adopted release 0.2.0-demo"
state = "released"
epics = ["01M2H5T1205GXC7WDK3G949GYJ", "01M2H5T12AMDB83JD0BVTR1BQP", "01M2H5T12NSRFVQ2H4YCE7ZX30", "01M2H5T12W9P6BA3BYVYJFFB4T"]
created = "2026-10-26T17:50:03Z"
updated = "2026-11-29T21:18:45Z"

[[criteria]]
text = "given a logged-in player with currency, when they browse the store and buy an item, then the balance is debited, the item appears in inventory and can be equipped"
bound = false

[[criteria]]
text = "given an administrator, when they manage items, players and matches through the admin API, then the actions are authorized, validated and recorded"
bound = false

[[criteria]]
text = "given the game client, when it signs in with a bearer token and joins the matchmaking queue, then it is paired by rating window and assigned a server"
bound = false
+++
