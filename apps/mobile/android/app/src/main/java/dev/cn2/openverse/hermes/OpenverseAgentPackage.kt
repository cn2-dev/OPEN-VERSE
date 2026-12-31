// OPEN-VERSE Mobile Local Agent - React Native Package
// Registers OpenverseAgentModule with the React Native host.
// Separated from hermes-agent/ desktop code.

package dev.cn2.openverse.hermes

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager
import dev.cn2.openverse.hermes.OpenverseAgentModule
import kotlin.reflect.KClass

class OpenverseAgentPackage : ReactPackage {

  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(OpenverseAgentModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }

  companion object {
    // Used for reflection-based registration if needed
    val MODULE_CLASSES: List<KClass<out NativeModule>> = listOf(OpenverseAgentModule::class)
  }
}
