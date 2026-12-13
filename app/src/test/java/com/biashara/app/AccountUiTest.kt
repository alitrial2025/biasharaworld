package com.biashara.app

import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import com.biashara.app.data.DemoStore
import com.biashara.app.data.LiveBackend
import com.biashara.app.ui.AccountScreen
import com.biashara.app.ui.Page
import com.biashara.app.ui.BusinessSetupGuide
import com.biashara.app.ui.rememberIndustryCatalog
import org.json.JSONObject
import org.junit.Assert.assertEquals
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
    fun tourCanPauseResumeAndOpenAnIndustryModule() {
        var target = ""
        val fixture = JSONObject("""{"steps":[
          {"slug":"settings","title":"Business profile","detail":"Profile details","status":"Saved","done":true},
          {"slug":"industry","module":"properties","title":"Add a property or unit","detail":"Add one unit","status":"Get started","done":false}
        ]}""")
        compose.setContent {
            val catalog = rememberIndustryCatalog()
            catalog.options.forEach { (key, _) ->
                val choice = catalog.industry(key)
                check(choice.firstTask.isNotBlank() && choice.taskDetail.isNotBlank())
            }
            BiasharaTheme {
                Page {
                    BusinessSetupGuide("property-tour", { fixture }) { slug, module -> target = "$slug/$module" }
                }
            }
        }
        compose.onNodeWithText("Take the tour").performClick()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Add one unit").assertExists()
        compose.onNodeWithText("Finish later").performClick()
        compose.onNodeWithText("Resume tour").performClick()
        compose.onNodeWithText("Open this step").performClick()
        compose.runOnIdle { assertEquals("industry/properties", target) }
        compose.onNodeWithText("Resume tour").performClick()
        compose.onNodeWithText("Finish tour").performClick()
        compose.onNodeWithText("Replay tour").assertExists()
        compose.onNodeWithText("Hide steps").assertExists()
    }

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
