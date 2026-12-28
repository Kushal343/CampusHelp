# PowerShell 7. Default mode refuses to package a release without matching Firebase config.
param([switch]$Preview)
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    if (!(Test-Path "google-services.json") -and !$Preview) {
        throw "Missing Android Firebase configuration. Use -Preview only for local testing."
    }
    if (!(Test-Path "private/campushelp.p12") -or !(Test-Path "private/store.pass")) {
        throw "Restore the existing signing identity before building."
    }
    $cache = "../.cache/droid"
    if (Test-Path "$cache/gradle-8.13/bin/gradle.bat") {
        $env:JAVA_HOME = (Get-ChildItem "$cache/jdk-17*" -Directory | Select-Object -First 1).FullName
        $env:ANDROID_HOME = (Resolve-Path "$cache/sdk").Path
        $env:GRADLE_USER_HOME = (Resolve-Path "../.cache/g").Path
        $gradle = "$cache/gradle-8.13/bin/gradle.bat"
    } else {
        $gradle = "./gradlew.bat"
    }
    & $gradle --console plain assembleRelease bundleRelease lintRelease
    if ($LASTEXITCODE) { throw "Gradle build or lint failed" }
    $apk = "build/outputs/apk/release/CampusHelp-release.apk"
    $aab = "build/outputs/bundle/release/CampusHelp-release.aab"
    $tools = "$env:ANDROID_HOME/build-tools/35.0.0"
    $info = & "$env:JAVA_HOME/bin/java.exe" -jar "$tools/lib/apksigner.jar" verify --print-certs $apk
    if ($LASTEXITCODE -or !($info -match "52e518ac8b784205ab4911f343f0e5f4cb70b08deda78e5e4b71c45df1cb9451")) {
        throw "Unexpected APK signer"
    }
    $check = & "$env:JAVA_HOME/bin/jarsigner.exe" '-J-Duser.language=en' -verify $aab
    if ($LASTEXITCODE -or !($check -match "jar verified")) { throw "Invalid AAB signature" }
    $version = (Get-Content build/outputs/apk/release/output-metadata.json -Raw | ConvertFrom-Json).elements[0].versionName
    $name = if ($Preview) {"CampusHelp-$version-test"} else {"CampusHelp-$version"}
    New-Item -ItemType Directory -Force dist | Out-Null
    Copy-Item $apk "dist/$name.apk"
    Copy-Item $aab "dist/$name.aab"
    Get-FileHash "dist/$name.apk","dist/$name.aab"
} finally {
    Pop-Location
}
