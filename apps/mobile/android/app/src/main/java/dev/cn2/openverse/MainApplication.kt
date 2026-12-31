package dev.cn2.openverse

import android.app.Application
import android.content.ActivityNotFoundException
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.defaults.DefaultReactNativeHost
import dev.cn2.openverse.DeviceInfoPackage
import dev.cn2.openverse.KeepAwakePackage
import dev.cn2.openverse.ScreenLockPackage
import dev.cn2.openverse.download.DownloadPackage
import dev.cn2.openverse.storage.StoragePackage
import dev.cn2.openverse.vector.VectorBoxPackage
import dev.cn2.openverse.webscraper.WebScraperPackage
import dev.cn2.openverse.pdfparser.PdfParserPackage
import dev.cn2.openverse.scheduledjobs.ScheduledJobsPackage
import dev.cn2.openverse.sharedcontent.SharedContentPackage
import dev.cn2.openverse.quickcontext.QuickContextPackage
import dev.cn2.openverse.assistant.AssistantPackage
import dev.cn2.openverse.messaging.MessagingPackage
import dev.cn2.openverse.alarms.AlarmPackage
import dev.cn2.openverse.loopbackauth.LoopbackAuthPackage
import dev.cn2.openverse.network.SafeCookieJarContainer
import dev.cn2.openverse.hermes.OpenverseAgentPackage

class MainApplication : Application(), ReactApplication {

  override val reactNativeHost: ReactNativeHost =
      object : DefaultReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
              add(DeviceInfoPackage())
              add(KeepAwakePackage())
              add(ScreenLockPackage())
              add(DownloadPackage())
              add(StoragePackage())
              add(VectorBoxPackage())
              add(WebScraperPackage())
              add(PdfParserPackage())
              add(ScheduledJobsPackage())
              add(SharedContentPackage())
              add(QuickContextPackage())
              add(AssistantPackage())
              add(MessagingPackage())
              add(AlarmPackage())
              add(LoopbackAuthPackage())
              add(OpenverseAgentPackage())
            }

        override fun getJSMainModuleName(): String = "index"

        override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG

        override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
        override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
      }

  override val reactHost: ReactHost
    get() = getDefaultReactHost(applicationContext, reactNativeHost)

  override fun onCreate() {
    super.onCreate()
    SafeCookieJarContainer.install(this)
    loadReactNative(this)
  }
}

