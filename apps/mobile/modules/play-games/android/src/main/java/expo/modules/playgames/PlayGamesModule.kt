package expo.modules.playgames

import com.google.android.gms.games.PlayGames
import com.google.android.gms.games.PlayGamesSdk
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Play Games Services v2 sign-in for Bao. Play Games signs the player in automatically when the
 * game starts (once initialized); `signIn` shows the sign-in prompt if that didn't happen, and
 * `serverAuthCode` returns a one-time code the server exchanges for the player's id.
 * Nothing runs until JS calls `initialize`, so builds without a games App ID are unaffected.
 */
class PlayGamesModule : Module() {
  private var initialized = false

  private val activity
    get() = appContext.currentActivity ?: throw CodedException("ERR_NO_ACTIVITY", "No activity", null)

  override fun definition() = ModuleDefinition {
    Name("PlayGames")

    Function("initialize") {
      if (!initialized) {
        val context = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "No context", null)
        PlayGamesSdk.initialize(context)
        initialized = true
      }
    }

    AsyncFunction("isAuthenticated") { promise: Promise ->
      PlayGames.getGamesSignInClient(activity).isAuthenticated.addOnCompleteListener { task ->
        promise.resolve(task.isSuccessful && task.result.isAuthenticated)
      }
    }

    AsyncFunction("signIn") { promise: Promise ->
      PlayGames.getGamesSignInClient(activity).signIn().addOnCompleteListener { task ->
        promise.resolve(task.isSuccessful && task.result.isAuthenticated)
      }
    }

    AsyncFunction("serverAuthCode") { webClientId: String, promise: Promise ->
      PlayGames.getGamesSignInClient(activity)
        .requestServerSideAccess(webClientId, false)
        .addOnCompleteListener { task ->
          if (task.isSuccessful) promise.resolve(task.result)
          else promise.reject(CodedException("ERR_SERVER_ACCESS", task.exception?.message ?: "No server auth code", task.exception))
        }
    }
  }
}
