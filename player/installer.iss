; AI Arcade - Windows installer (Inno Setup 6). Built by .github/workflows/player-build.yml:
;   iscc /DAppVersion=1.0.0 /DBundle="<dist>\AI Arcade" /DOutDir=<dir> player\installer.iss
; Installs for the current user only (no admin prompt). Player data in %LOCALAPPDATA%\AI Arcade is kept on uninstall.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef Bundle
  #define Bundle "..\dist\AI Arcade"
#endif
#ifndef OutDir
  #define OutDir "..\dist"
#endif

[Setup]
AppId={{6F1C2B7E-3D4A-4C8B-9E21-AA0C5D7F4B19}
AppName=AI Arcade
AppVersion={#AppVersion}
AppPublisher=AI Arcade
DefaultDirName={localappdata}\Programs\AI Arcade
DefaultGroupName=AI Arcade
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir={#OutDir}
OutputBaseFilename=AI-Arcade-{#AppVersion}-Windows-Setup
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\launcher\icon.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes

[Files]
Source: "{#Bundle}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[InstallDelete]
; a clean copy on update (player data lives elsewhere and is not touched)
Type: filesandordirs; Name: "{app}\app"
Type: filesandordirs; Name: "{app}\packages"
Type: filesandordirs; Name: "{app}\web"

[Icons]
Name: "{group}\AI Arcade"; Filename: "{app}\python\pythonw.exe"; Parameters: "-s ""{app}\launcher\launcher.py"""; WorkingDir: "{app}"; IconFilename: "{app}\launcher\icon.ico"
Name: "{group}\Read me"; Filename: "{app}\README.txt"
Name: "{userdesktop}\AI Arcade"; Filename: "{app}\python\pythonw.exe"; Parameters: "-s ""{app}\launcher\launcher.py"""; WorkingDir: "{app}"; IconFilename: "{app}\launcher\icon.ico"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Run]
Filename: "{app}\python\pythonw.exe"; Parameters: "-s ""{app}\launcher\launcher.py"""; WorkingDir: "{app}"; Description: "Start AI Arcade now"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
