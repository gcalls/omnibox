// Hộp chọn cách gọi khi Omnibox được mở bởi click-to-call (link tel: / yêu cầu gọi từ PowerApp, trình duyệt,
// Danh bạ – App.tsx). Mở Omnibox bình thường thì không hiện.
//   Internet → chuyển số vào callbox.gcalls.co (người dùng tự bấm gọi trên web app)
//   SIM      → gọi bằng SIM: iOS mở "telephony:" (cách Apple quy định cho app gọi mặc định – "tel:" sẽ quay lại
//              chính Omnibox); Android TelecomManager.placeCall (SimCallModule, quyền CALL_PHONE – xin kèm lớp phủ
//              mũi tên), không có quyền thì mở trình quay số của máy.
import React from 'react';
import { Linking, NativeModules, PermissionsAndroid, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { requestWithOverlay } from '../services/permissions';

const { SimCallModule } = NativeModules;

const vi = (() => {
  try {
    return /^vi/i.test(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch (e) {
    return false;
  }
})();
const T = vi
  ? { title: 'Gọi bằng', internet: 'Internet', internetSub: 'Qua tổng đài Gcalls', sim: 'SIM', simSub: 'Cuộc gọi di động thường', cancel: 'Huỷ' }
  : { title: 'Call using', internet: 'Internet', internetSub: 'Through the Gcalls call center', sim: 'SIM', simSub: 'Regular mobile call', cancel: 'Cancel' };

/** Gọi bằng SIM. Trả về false nếu không mở được. */
export async function callWithSim(raw: string): Promise<boolean> {
  // Số giữ nguyên như link (có thể có khoảng trắng, dấu chấm/gạch) – URL gọi SIM chỉ nhận chữ số và + * #
  const number = raw.replace(/[^\d+*#]/g, '');
  try {
    if (Platform.OS === 'ios') {
      await Linking.openURL(`telephony:${number}`);
      return true;
    }
    const perm = PermissionsAndroid.PERMISSIONS.CALL_PHONE;
    if (!(await PermissionsAndroid.check(perm))) {
      await requestWithOverlay(() => PermissionsAndroid.request(perm));
    }
    await SimCallModule.call(number); // không có quyền → mở trình quay số, đã điền sẵn số
    return true;
  } catch (e) {
    return false;
  }
}

export default function CallChooser({
  number,
  onInternet,
  onSim,
  onCancel,
}: {
  number: string;
  onInternet: () => void;
  onSim: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.backdrop}>
      <TouchableOpacity accessibilityLabel={T.cancel} style={StyleSheet.absoluteFill} onPress={onCancel} />
      <View style={styles.sheet}>
        <Text style={styles.title}>{T.title}</Text>
        <Text style={styles.number}>{number}</Text>
        <TouchableOpacity accessibilityRole="button" style={[styles.option, styles.primary]} onPress={onInternet}>
          <Text style={styles.icon}>🌐</Text>
          <View style={styles.optionText}>
            <Text style={[styles.optionTitle, styles.onPrimary]}>{T.internet}</Text>
            <Text style={[styles.optionSub, styles.onPrimarySub]}>{T.internetSub}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={[styles.option, styles.secondary]} onPress={onSim}>
          <Text style={styles.icon}>📱</Text>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>{T.sim}</Text>
            <Text style={styles.optionSub}>{T.simSub}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={styles.cancel} onPress={onCancel}>
          <Text style={styles.cancelText}>{T.cancel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(30, 20, 60, 0.55)', justifyContent: 'flex-end', zIndex: 900, elevation: 900 },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 28 },
  title: { fontSize: 15, color: '#615b73', textAlign: 'center' },
  number: { fontSize: 24, fontWeight: '700', color: '#1f1b2e', textAlign: 'center', marginTop: 4, marginBottom: 18 },
  option: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 14, marginBottom: 10 },
  primary: { backgroundColor: '#673ab7' },
  secondary: { backgroundColor: '#f6f2fc', borderWidth: 1, borderColor: '#e6e0f2' },
  icon: { fontSize: 26, marginRight: 14 },
  optionText: { flex: 1 },
  optionTitle: { fontSize: 17, fontWeight: '700', color: '#4527a0' },
  optionSub: { fontSize: 13, color: '#615b73', marginTop: 2 },
  onPrimary: { color: '#fff' },
  onPrimarySub: { color: '#ede7f6' },
  cancel: { alignItems: 'center', paddingVertical: 12, marginTop: 2 },
  cancelText: { fontSize: 16, color: '#615b73', fontWeight: '600' },
});
