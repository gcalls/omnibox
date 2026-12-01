package co.gcalls.shell;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.PackageList;
import com.facebook.react.bridge.ReactContext;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class LocalStorageModulePackage implements ReactPackage {
    @Override
    public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
        List<NativeModule> modules = new ArrayList<>();
        modules.add(new LocalStorageModule(reactContext));
        modules.add(new AppUpdateModule(reactContext));
        modules.add(new SimCallModule(reactContext));
        return modules;
    }

    @Override
    public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
        return Collections.emptyList();
    }
}