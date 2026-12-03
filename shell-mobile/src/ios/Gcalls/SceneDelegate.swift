import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import Intents
import UIKit
import UserNotifications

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

  // Omnibox không còn thông báo / badge (1.1.0 – chỉ gọi ra, gửi SMS): mỗi lần app hiện lên thì xoá thông báo bản cũ
  // trong Trung tâm thông báo và đưa số đỏ trên icon về 0
  func sceneDidBecomeActive(_ scene: UIScene) {
    let center = UNUserNotificationCenter.current()
    center.removeAllDeliveredNotifications()
    center.removeAllPendingNotificationRequests()
    if #available(iOS 16.0, *) {
      center.setBadgeCount(0)
    } else {
      UIApplication.shared.applicationIconBadgeNumber = 0
    }
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    // Cuộc gọi từ danh bạ / lịch sử cuộc gọi / Siri (CallKit) → gcalls://<số> cho JS (Linking)
    // Số lấy từ NSUserActivity; không có thì lấy số StartCallIntentHandler (AppDelegate) đã lưu khi iOS hỏi handler
    let phone = Self.phoneNumber(from: userActivity)
      ?? (Self.isCallActivity(userActivity) ? UserDefaults.standard.string(forKey: "pendingCall") : nil)
    if let phone = phone, !phone.isEmpty {
      Self.savePhoneNumber(phone)
      Self.emitToJS(phone)
      return
    }
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  /// Gửi gcalls://<số> tới sự kiện Linking 'url' của JS (App.tsx → hộp chọn Internet/SIM).
  /// KHÔNG dùng RCTLinkingManager.application(_:open:options:): app có UISceneConfigurations nên RN 0.88 coi là
  /// scene app và hàm đó trả NO, không phát sự kiện (RCTLinkingManager.mm handleAppDelegateURL) – lỗi của 1.0.6.
  /// RCTLinkingManager lắng nghe "RCTOpenURLNotification" (userInfo["url"]) – cùng cơ chế postNotificationWithURL.
  private static func emitToJS(_ phone: String) {
    let encoded = phone.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? phone
    NotificationCenter.default.post(
      name: Notification.Name("RCTOpenURLNotification"),
      object: nil,
      userInfo: ["url": "gcalls://" + encoded]
    )
  }

  private static func isCallActivity(_ activity: NSUserActivity) -> Bool {
    let t = activity.activityType
    return t == "INStartCallIntent" || t == "INStartAudioCallIntent" || activity.interaction?.intent is INStartCallIntent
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
    // Chỉ bỏ "tel:", giữ nguyên số như iOS giao (không bỏ khoảng trắng/dấu, không đổi +84) – như utils/phone.js
    if value.lowercased().hasPrefix("tel:") { value = String(value.dropFirst(4)) }
    value = value.trimmingCharacters(in: .whitespaces)
    return value.isEmpty ? nil : value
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
