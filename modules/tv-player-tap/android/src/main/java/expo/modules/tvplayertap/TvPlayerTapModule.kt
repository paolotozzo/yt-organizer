package expo.modules.tvplayertap

import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Taps a view at a point given as fractions of its size, as a finger would. The TV app uses it to
 * bring up the embedded YouTube player's own controls, which appear only on a tap: a TV remote
 * has no touch screen, and the player ignores keys.
 *
 * A touch would also hand the keyboard focus to the WebView, and the remote's buttons would then
 * move between the player's own buttons (select opened its "More videos" panel). So any WebView
 * under the tapped view is made unfocusable first, and the focus stays where it was.
 */
class TvPlayerTapModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TvPlayerTap")

    AsyncFunction("tapAsync") { view: View, xFraction: Double, yFraction: Double ->
      tap(view, (view.width * xFraction).toFloat(), (view.height * yFraction).toFloat())
    }.runOnQueue(Queues.MAIN)
  }

  private fun tap(view: View, x: Float, y: Float) {
    val previouslyFocusedView = view.rootView.findFocus()
    keepWebViewsFromTakingFocus(view)

    val downTime = SystemClock.uptimeMillis()
    dispatchTouch(view, downTime, downTime, MotionEvent.ACTION_DOWN, x, y)
    dispatchTouch(view, downTime, downTime + TAP_DURATION_MILLISECONDS, MotionEvent.ACTION_UP, x, y)

    if (previouslyFocusedView != null && !previouslyFocusedView.isFocused) {
      previouslyFocusedView.requestFocus()
    }
  }

  private fun keepWebViewsFromTakingFocus(view: View) {
    if (view is WebView) {
      view.isFocusable = false
      view.isFocusableInTouchMode = false
      return
    }

    if (view is ViewGroup) {
      for (childIndex in 0 until view.childCount) {
        keepWebViewsFromTakingFocus(view.getChildAt(childIndex))
      }
    }
  }

  private fun dispatchTouch(view: View, downTime: Long, eventTime: Long, action: Int, x: Float, y: Float) {
    val event = MotionEvent.obtain(downTime, eventTime, action, x, y, 0)
    try {
      view.dispatchTouchEvent(event)
    } finally {
      event.recycle()
    }
  }

  private companion object {
    const val TAP_DURATION_MILLISECONDS = 50L
  }
}
