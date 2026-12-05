' JewelOS Silent Background Supervisor Runner
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "D:\JEWELOS"
WshShell.Run "node.exe ""D:\JEWELOS\scripts\backend-supervisor.js""", 0, False

