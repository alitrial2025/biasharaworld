package com.biashara.app

import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import com.biashara.app.data.DemoStore
import com.biashara.app.data.LiveBackend
import com.biashara.app.ui.AccountScreen
import com.biashara.app.ui.BiasharaTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w320dp-h720dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AccountUiTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun existingShortPasswordsCanSignInAndSignupRequiresEightCharacters() {
        compose.setContent {
            val context = LocalContext.current
            val scope = rememberCoroutineScope()
            val backend = remember { LiveBackend(context, scope, DemoStore(real = true)) }
            BiasharaTheme { AccountScreen(backend) }
        }
        compose.onNode(hasSetTextAction() and hasText("Email address")).performTextReplacement("owner@example.com")
        compose.onNode(hasSetTextAction() and hasText("Password")).performTextReplacement("six123")
        compose.onNodeWithText("Sign in").assertIsEnabled()
        compose.onNodeWithContentDescription("Show password").performClick()
        compose.onNodeWithContentDescription("Hide password").assertExists()

        compose.onNodeWithText("Create an account").performScrollTo().performClick()
        compose.onNode(hasSetTextAction() and hasText("Your name")).performTextReplacement("Owner")
        compose.onNode(hasSetTextAction() and hasText("Password")).performTextReplacement("six123")
        compose.onNode(hasClickAction() and hasText("Create account")).assertIsNotEnabled()
        compose.onNode(hasSetTextAction() and hasText("Password")).performTextReplacement("eight123")
        compose.onNode(hasClickAction() and hasText("Create account")).assertIsEnabled()
    }
}
