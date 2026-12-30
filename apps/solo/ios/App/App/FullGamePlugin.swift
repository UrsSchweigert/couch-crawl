import Foundation
import Capacitor
import StoreKit

/// The one thing for sale: every floor below the free ones, for good. The same id stands in App Store
/// Connect and in FullGame.storekit.
private let fullGame = "com.wickwardens.game.full"

/// Apple's store for the pages (apps/solo/src/instead/fullGame.ts). It answers and decides nothing.
/// StoreKit keeps what was bought on the device, so `status` needs no network.
@objc(FullGamePlugin)
public class FullGamePlugin: CAPInstancePlugin, CAPBridgedPlugin {
    public let identifier = "FullGamePlugin"
    public let jsName = "FullGame"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "price", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]
    private var updates: Task<Void, Never>?

    /// What happens outside a purchase in the app: a parent approves, Apple refunds, or it is bought on
    /// another device. Listened to from the start, as Apple asks.
    override public func load() {
        updates = Task { [weak self] in
            for await update in StoreKit.Transaction.updates {
                var owned: Bool?
                if case .verified(let transaction) = update {
                    await transaction.finish()
                    // What the transaction says: the list of what is owned may not have it yet.
                    if transaction.productID == fullGame {
                        owned = transaction.revocationDate == nil
                    }
                }
                if owned == nil {
                    owned = await FullGamePlugin.isOwned()
                }
                self?.notifyListeners("changed", data: ["owned": owned == true])
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    @objc public func status(_ call: CAPPluginCall) {
        Task {
            let owned = await FullGamePlugin.isOwned()
            call.resolve(["owned": owned])
        }
    }

    /// Without `price` the store has been reached and does not have it.
    @objc public func price(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: [fullGame])
                if let product = products.first {
                    call.resolve(["price": product.displayPrice])
                } else {
                    call.resolve([:])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc public func buy(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: [fullGame])
                guard let product = products.first else {
                    call.reject("The store does not have \(fullGame)")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    if case .verified(let transaction) = verification {
                        await transaction.finish()
                        // Told this way too: a page loaded anew meanwhile gets no answer to its call.
                        self.notifyListeners("changed", data: ["owned": true])
                        call.resolve(["outcome": "bought"])
                    } else {
                        call.reject("The purchase is not signed by Apple")
                    }
                case .pending:
                    call.resolve(["outcome": "pending"])
                case .userCancelled:
                    call.resolve(["outcome": "cancelled"])
                @unknown default:
                    call.reject("An answer that this version does not know")
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Apple may ask for the password here, so only for somebody who has tapped "Restore purchase".
    @objc public func restore(_ call: CAPPluginCall) {
        Task {
            var owned = await FullGamePlugin.isOwned()
            var cancelled = false
            if !owned {
                do {
                    try await AppStore.sync()
                } catch StoreKitError.userCancelled {
                    cancelled = true
                } catch {
                    call.reject(error.localizedDescription)
                    return
                }
                owned = await FullGamePlugin.isOwned()
            }
            call.resolve(["owned": owned, "cancelled": cancelled])
        }
    }

    /// Signed by Apple, and not refunded.
    private static func isOwned() async -> Bool {
        for await entitlement in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement,
               transaction.productID == fullGame,
               transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }
}
