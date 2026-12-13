package com.biashara.app.ui

import android.util.Patterns
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.biashara.app.data.LiveBackend

private enum class AccountMode { SIGN_IN, SIGN_UP, FORGOT }

@Composable
fun AccountScreen(backend: LiveBackend) {
    var mode by rememberSaveable { mutableStateOf(AccountMode.SIGN_IN) }
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var revealPassword by remember { mutableStateOf(false) }
    var business by rememberSaveable { mutableStateOf("") }
    var location by rememberSaveable { mutableStateOf("") }
    var type by rememberSaveable { mutableStateOf("") }
    val catalog = rememberIndustryCatalog()
    val focus = LocalFocusManager.current

    var shops by rememberSaveable { mutableStateOf(false) }
    if (shops && !backend.authenticated && !backend.recovery) {
        BackHandler { shops = false }
        Box(Modifier.fillMaxSize().background(Canvas).safeDrawingPadding().imePadding()) {
            ShopsScreen(load = backend::browseShops, back = { shops = false })
        }
        return
    }
    val recovery = backend.recovery
    val restoring = backend.authenticated && !backend.workspaceLoaded && !recovery
    val onboard = backend.authenticated && backend.workspaceLoaded && !backend.hasBusiness && !recovery
    val signUp = !onboard && !recovery && mode == AccountMode.SIGN_UP
    val forgot = !onboard && !recovery && mode == AccountMode.FORGOT
    var name by rememberSaveable(onboard, backend.accountName) {
        mutableStateOf(if (onboard) backend.accountName.take(200) else "")
    }

    fun switchMode(next: AccountMode) {
        mode = next
        password = ""
        revealPassword = false
    }

    val canSubmit = !backend.busy && when {
        restoring -> true
        recovery -> password.length >= 8
        onboard -> name.isNotBlank() && business.isNotBlank() && location.isNotBlank() &&
            catalog.options.any { it.first == type }
        forgot -> Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()
        signUp -> Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches() &&
            name.isNotBlank() && password.length >= 8
        else -> Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches() && password.isNotEmpty()
    }
    fun submit() {
        if (!canSubmit) return
        focus.clearFocus()
        if (restoring && backend.hasPending) {
            backend.retry()
            return
        }
        backend.action {
            when {
                restoring -> backend.load()
                recovery -> backend.resetPassword(password)
                onboard -> backend.createBusiness(name, business, location, type)
                signUp -> backend.signUp(email, password, name)
                forgot -> backend.forgot(email)
                else -> backend.signIn(email, password)
            }
            password = ""
            revealPassword = false
        }
    }

    BackHandler(
        enabled = !backend.busy && !backend.authenticated && mode != AccountMode.SIGN_IN,
    ) { switchMode(AccountMode.SIGN_IN) }

    val title = when {
        restoring -> "Opening your workspace"
        recovery -> "Choose a new password"
        onboard -> "Set up your business"
        signUp -> "Create your account"
        forgot -> "Reset your password"
        else -> "Sign in to your workspace"
    }
    val action = when {
        backend.busy -> "Please wait…"
        restoring && backend.hasPending -> "Retry unconfirmed save"
        restoring -> "Retry connection"
        recovery -> "Save password"
        onboard -> "Create business"
        signUp -> "Create account"
        forgot -> "Send reset email"
        else -> "Sign in"
    }
    Box(
        Modifier.fillMaxSize().background(Canvas).safeDrawingPadding().imePadding(),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.widthIn(max = 520.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(26.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            BrandName()
            AppText(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
            when {
                restoring -> AppText("Reconnect to load your existing business.", color = Muted)
                onboard -> AppText("Your business type determines which tools appear on your dashboard.", color = Muted)
                forgot -> AppText("Enter the email address you use for BiasharaOS.", color = Muted)
            }
            if (backend.error.isNotBlank()) {
                SurfaceCard(modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive }, color = RoseMist) {
                    AppText(backend.error, color = Coral)
                }
            }
            if (backend.notice.isNotBlank()) {
                SurfaceCard(modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = Mint) {
                    AppText(backend.notice, color = Green)
                }
            }

            if (onboard || signUp) {
                OutlinedTextField(
                    name, { name = it.take(200) }, label = { AppText("Your name") },
                    singleLine = true, enabled = !backend.busy, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
                )
            }
            if (onboard) {
                OutlinedTextField(
                    business, { business = it.take(200) }, label = { AppText("Business name") },
                    singleLine = true, enabled = !backend.busy, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
                )
                OutlinedTextField(
                    location, { location = it.take(100) }, label = { AppText("Location") },
                    singleLine = true, enabled = !backend.busy, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                )
                ToolSelect("Business type", type, listOf("" to "Choose your business type") + catalog.options) {
                    if (!backend.busy) type = it
                }
            } else if (!restoring && !recovery) {
                OutlinedTextField(
                    email, { email = it.take(254) }, label = { AppText("Email address") },
                    singleLine = true, enabled = !backend.busy, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Email, imeAction = if (forgot) ImeAction.Done else ImeAction.Next,
                    ),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                )
            }
            if (!restoring && !onboard && !forgot) {
                OutlinedTextField(
                    password, { password = it }, label = { AppText(if (recovery) "New password" else "Password") },
                    singleLine = true, enabled = !backend.busy, modifier = Modifier.fillMaxWidth(),
                    visualTransformation = if (revealPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                    supportingText = if (recovery || signUp) ({ AppText("Use at least 8 characters.") }) else null,
                    trailingIcon = {
                        IconButton(onClick = { revealPassword = !revealPassword }, enabled = !backend.busy) {
                            AppIcon(
                                if (revealPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                if (revealPassword) "Hide password" else "Show password",
                            )
                        }
                    },
                )
            }

            PrimaryButton(action, ::submit, enabled = canSubmit, tone = Green)
            if (!backend.authenticated) {
                if (mode == AccountMode.SIGN_IN) {
                    TextButton(onClick = { switchMode(AccountMode.SIGN_UP) }, enabled = !backend.busy) {
                        AppText("Create an account")
                    }
                    TextButton(onClick = { switchMode(AccountMode.FORGOT) }, enabled = !backend.busy) {
                        AppText("Forgot password?")
                    }
                    TextButton(onClick = { shops = true }, enabled = !backend.busy) {
                        AppText("Browse shops")
                    }
                } else {
                    TextButton(onClick = { switchMode(AccountMode.SIGN_IN) }, enabled = !backend.busy) {
                        AppText("Back to sign in")
                    }
                }
            }
            if (backend.authenticated) {
                TextButton(onClick = { backend.action { backend.signOut() } }, enabled = !backend.busy) {
                    AppText("Sign out")
                }
            }
        }
    }
}
