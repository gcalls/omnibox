package co.gcalls.shell;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.telecom.TelecomManager;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

/**
 * Gọi bằng SIM (nút "SIM" ở hộp chọn khi click-to-call – components/CallChooser.tsx).
 *  - Có quyền CALL_PHONE: TelecomManager.placeCall → gọi ngay qua SIM (tài khoản gọi mặc định của máy).
 *    Không dùng Intent ACTION_CALL "tel:" vì Omnibox cũng nhận intent đó → mở lại chính Omnibox.
 *  - Không có quyền: mở trình quay số mặc định của máy (đã điền sẵn số), người dùng bấm gọi.
 */
public class SimCallModule extends ReactContextBaseJavaModule {

    public SimCallModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @Override
    public String getName() {
        return "SimCallModule";
    }

    /** Kết quả: "called" (đã gọi qua SIM) | "dialer" (đã mở trình quay số) | lỗi. */
    @ReactMethod
    public void call(String number, Promise promise) {
        Context ctx = getReactApplicationContext();
        Uri uri = Uri.fromParts("tel", number, null);
        TelecomManager telecom = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
        try {
            if (telecom != null && ctx.checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) {
                telecom.placeCall(uri, new Bundle());
                promise.resolve("called");
                return;
            }
            Intent dial = new Intent(Intent.ACTION_DIAL, uri);
            String dialer = telecom != null ? telecom.getDefaultDialerPackage() : null;
            if (dialer != null && !dialer.equals(ctx.getPackageName())) dial.setPackage(dialer);
            dial.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(dial);
            promise.resolve("dialer");
        } catch (Exception e) {
            promise.reject("sim_call", e);
        }
    }
}
