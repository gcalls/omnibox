import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import Intents
import UIKit

class SceneDelegate: RCTDefaultReactNativeFactoryDelegate, UIWindowSceneDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }

    dependencyProvider = RCTAppDependencyProvider()
    reactNativeFactory = RCTReactNativeFactory(delegate: self)
    window = UIWindow(windowScene: windowScene)
    
    #if DEBUG
    let devMenuConfiguration = RCTDevMenuConfiguration(
      devMenuEnabled: true,
      shakeGestureEnabled: true,
      keyboardShortcutsEnabled: true
    )
    reactNativeFactory?.devMenuConfiguration = devMenuConfiguration
    #endif
    
    reactNativeFactory?.startReactNative(
      withModuleName: "Gcalls",
      in: window,
      connectionOptions: connectionOptions
    )

    // Mở app lạnh từ danh bạ / lịch sử cuộc gọi / Siri: lưu số để JS đọc khi khởi động
    for activity in connectionOptions.userActivities {
      _ = Self.phoneNumber(from: activity).map(Self.savePhoneNumber)
    }

   
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    // Cuộc gọi từ danh bạ / lịch sử cuộc gọi / Siri (CallKit) → gcalls://<số> cho JS (Linking)
    if let phone = Self.phoneNumber(from: userActivity) {
      Self.savePhoneNumber(phone)
      if let url = URL(string: "gcalls://" + (phone.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? phone)) {
        RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
      }
      return
    }
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  /// Số điện thoại cần gọi, từ yêu cầu gọi hệ thống giao cho app:
  ///  - iOS 18.2+, Omnibox là app gọi mặc định (Cài đặt → Ứng dụng → Ứng dụng mặc định → Gọi): bấm `tel:` trong
  ///    PowerApp / Safari / Danh bạ → iOS giao INStartCallIntent qua NSUserActivity. Info.plist PHẢI khai báo
  ///    NSUserActivityTypes = INStartCallIntent (+ INStartAudioCallIntent), nếu không iOS gọi bằng SIM.
  ///  - Lịch sử cuộc gọi / Siri: INStartCallIntent (iOS 13+) hoặc INStartAudioCallIntent (cũ).
  private static func phoneNumber(from activity: NSUserActivity) -> String? {
    let intent = activity.interaction?.intent
    var raw: String?
    if let call = intent as? INStartCallIntent { raw = call.contacts?.first?.personHandle?.value }
    if raw == nil, let call = intent as? INStartAudioCallIntent { raw = call.contacts?.first?.personHandle?.value }
    guard var value = raw else { return nil }
    // "tel:090 123.45-67", "(+84) 90…" → chỉ giữ chữ số và dấu + ở đầu
    if value.lowercased().hasPrefix("tel:") { value = String(value.dropFirst(4)) }
    let plus = value.trimmingCharacters(in: .whitespaces).hasPrefix("+") ? "+" : ""
    let digits = value.filter(\.isNumber)
    return digits.isEmpty ? nil : plus + digits
  }

  /// phoneNumber: số gần nhất (callbox điền sẵn); pendingCall: yêu cầu gọi MỚI chưa xử lý – JS (App.tsx) đọc khi
  /// mở để hiện hộp chọn Internet/SIM (components/CallChooser.tsx) rồi xoá. Cần cho khởi động lạnh và lúc app
  /// còn ở màn khởi động/điều khoản (chưa nghe được sự kiện Linking).
  private static func savePhoneNumber(_ phone: String) {
    UserDefaults.standard.set(phone, forKey: "phoneNumber")
    UserDefaults.standard.set(phone, forKey: "pendingCall")
  }

  override func bundleURL() -> URL? {
    #if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
    #else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
    #endif
  }
}
