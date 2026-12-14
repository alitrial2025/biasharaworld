package com.biashara.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalUriHandler
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.net.URI

internal fun isProviderPage(url: String, host: String): Boolean = runCatching {
    val uri = URI(url)
    uri.scheme == "https" && uri.rawAuthority == host
}.getOrDefault(false)

// A browser return only triggers a fresh server decision. Never trust a result from the URI.
@Composable
internal fun rememberProviderBrowser(host: String, onReturn: () -> Unit): (String) -> Boolean {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val browser = LocalUriHandler.current
    var waiting by rememberSaveable(host) { mutableStateOf(false) }
    val latest by rememberUpdatedState(onReturn)
    DisposableEffect(lifecycle, host) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && waiting) {
                waiting = false
                latest()
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    return { url ->
        if (!isProviderPage(url, host)) false else {
            waiting = true
            try {
                browser.openUri(url)
                true
            } catch (_: Exception) {
                waiting = false
                false
            }
        }
    }
}
