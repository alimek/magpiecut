// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "PhotosHelper",
  platforms: [.macOS(.v14)],
  products: [.executable(name: "magpie-photos", targets: ["PhotosHelper"])],
  targets: [.executableTarget(name: "PhotosHelper")]
)
