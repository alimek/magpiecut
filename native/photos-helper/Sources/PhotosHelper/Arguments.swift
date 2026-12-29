import Foundation

/// A command followed by `--name value` pairs. A name may repeat.
struct Arguments {
  let command: String
  private var values: [String: [String]] = [:]

  init(_ raw: some Sequence<String>) throws {
    var rest = Array(raw)[...]
    guard let command = rest.popFirst() else {
      throw Failure(.invalidArguments, "No command given")
    }
    self.command = command
    while let name = rest.popFirst() {
      guard name.hasPrefix("--"), let value = rest.popFirst() else {
        throw Failure(.invalidArguments, "Expected --name value, got \(name)")
      }
      values[String(name.dropFirst(2)), default: []].append(value)
    }
  }

  func all(_ name: String) -> [String] { values[name] ?? [] }

  func flag(_ name: String) -> Bool { all(name).first == "yes" }

  func text(_ name: String) throws -> String {
    guard let value = all(name).first else {
      throw Failure(.invalidArguments, "Missing --\(name)")
    }
    return value
  }

  func file(_ name: String) throws -> URL { URL(fileURLWithPath: try text(name)) }

  func positive(_ name: String) throws -> Int {
    guard let value = Int(try text(name)), value > 0 else {
      throw Failure(.invalidArguments, "--\(name) must be a whole number above 0")
    }
    return value
  }

  func milliseconds(_ name: String) throws -> [Int] {
    try all(name).map {
      guard let value = Int($0), value >= 0 else {
        throw Failure(.invalidArguments, "--\(name) must be whole milliseconds")
      }
      return value
    }
  }
}
