import CallKit
import Firebase
import Intents
import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  /// CXProvider (supportedHandleTypes = .phoneNumber) tạo ngay khi khởi động để iOS biết Omnibox là app CallKit gọi
  /// được số điện thoại. Trước đây provider chỉ được tạo khi JS dùng NativeModules.CallKitModule – mà JS không dùng.
  static let callKit = CallKitManager()

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // Firebase (Analytics, Crashlytics, Performance, Remote Config) – thu thập dữ liệu tắt mặc định (src/firebase.json),
    // chỉ bật sau khi người dùng đồng ý Điều khoản (src/services/firebase.ts)
    FirebaseApp.configure()
    // User agent mặc định cho WebView (trang f-callbox nhận diện như trình duyệt di động)
    UserDefaults.standard.register(defaults: [
      "UserAgent": "Mozilla/5.0 (Linux; Android 10; Android SDK built for x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.185 Mobile Safari/537.36"
    ])
    _ = Self.callKit
    return true
  }

  /// App gọi mặc định (iOS 18.2+): bấm `tel:` trong Safari / PowerApp / Danh bạ → iOS tạo INStartCallIntent và hỏi
  /// app một handler. Không có handler (Info.plist INIntentsSupported + hàm này) thì iOS tự gọi bằng SIM.
  /// Handler trả .continueInApp → iOS mở app với NSUserActivity chứa intent → SceneDelegate.scene(_:continue:).
  /// Apple chỉ gọi hàm này khi app hỗ trợ nhiều scene (Info.plist UIApplicationSupportsMultipleScenes = true).
  func application(_ application: UIApplication, handlerFor intent: INIntent) -> Any? {
    if intent is INStartCallIntent { return StartCallIntentHandler() }
    return nil
  }
}

/// Chấp nhận mọi yêu cầu gọi có số và giao cho app (hộp chọn Internet/SIM – components/CallChooser.tsx).
final class StartCallIntentHandler: NSObject, INStartCallIntentHandling {
  func resolveContacts(
    for intent: INStartCallIntent,
    with completion: @escaping ([INStartCallContactResolutionResult]) -> Void
  ) {
    guard let contacts = intent.contacts, !contacts.isEmpty else {
      completion([INStartCallContactResolutionResult.needsValue()])
      return
    }
    completion(contacts.map { INStartCallContactResolutionResult.success(with: $0) })
  }

  func handle(intent: INStartCallIntent, completion: @escaping (INStartCallIntentResponse) -> Void) {
    // Lưu số ngay tại đây (intent chắc chắn có contacts): phòng khi NSUserActivity iOS giao sau đó không kèm
    // interaction/intent → SceneDelegate và JS (App.tsx, pendingCall) vẫn có số để hiện hộp chọn Internet/SIM
    if var phone = intent.contacts?.first?.personHandle?.value {
      if phone.lowercased().hasPrefix("tel:") { phone = String(phone.dropFirst(4)) }
      phone = phone.trimmingCharacters(in: .whitespaces)
      if !phone.isEmpty {
        UserDefaults.standard.set(phone, forKey: "phoneNumber")
        UserDefaults.standard.set(phone, forKey: "pendingCall")
      }
    }
    completion(INStartCallIntentResponse(code: .continueInApp, userActivity: nil))
  }
}
