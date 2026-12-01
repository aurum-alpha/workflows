// swift-tools-version:5.9
// The package ci.yml's swift-spm-canary job builds through the real
// job-build-swift-spm, so the reusable job runs end to end in the catalog's
// own CI. The shape of the first caller: one executable target, macOS only,
// no dependencies.
import PackageDescription

let package = Package(
    name: "SwiftSpmCanary",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "SwiftSpmCanary",
            path: "Sources/SwiftSpmCanary"
        )
    ]
)
