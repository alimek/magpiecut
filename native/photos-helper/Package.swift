// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "PhotosHelper",
  platforms: [.macOS(.v15)],
  products: [.executable(name: "magpie-photos", targets: ["PhotosHelper"])],
  targets: [
    .executableTarget(
      name: "PhotosHelper",
      // A command-line tool has no bundle, so its Info.plist goes inside the binary.
      linkerSettings: [
        .unsafeFlags([
          "-Xlinker", "-sectcreate", "-Xlinker", "__TEXT", "-Xlinker", "__info_plist",
          "-Xlinker", "\(Context.packageDirectory)/Info.plist",
        ]),
        // Photos answers without a picture unless AppKit is loaded. A release build finds no direct
        // use of it and leaves it out.
        .unsafeFlags(["-Xlinker", "-needed_framework", "-Xlinker", "AppKit"]),
      ])
  ]
)
