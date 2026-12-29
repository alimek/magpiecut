// swift-tools-version: 6.4
import PackageDescription

let package = Package(
  name: "AudioHelper",
  platforms: [.macOS(.v15)],
  products: [.executable(name: "magpie-audio", targets: ["AudioHelper"])],
  targets: [
    .executableTarget(
      name: "AudioHelper",
      // A command-line tool has no bundle, so its Info.plist goes inside the binary.
      linkerSettings: [
        .unsafeFlags([
          "-Xlinker", "-sectcreate", "-Xlinker", "__TEXT", "-Xlinker", "__info_plist",
          "-Xlinker", "\(Context.packageDirectory)/Info.plist",
        ])
      ])
  ]
)
