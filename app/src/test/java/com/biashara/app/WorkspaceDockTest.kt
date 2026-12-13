package com.biashara.app

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import com.biashara.app.ui.*
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w320dp-h720dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WorkspaceDockTest {
    @get:Rule val compose = createComposeRule()

    @Test fun ownerCanOpenAFilteredIndustryQueueAndStaffSeeOnlyTheirOwnActions() {
        val role = mutableStateOf("Owner")
        var destination = "" to ""
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                WorkspaceDock(Screen.HOME, true, catalog.industry("real-estate"), role.value, catalog, 0, {}) {
                    slug, module -> destination = slug to module
                }
            }
        }
        compose.onNodeWithText("Website").assertIsDisplayed()
        compose.onNodeWithText("Shops").assertDoesNotExist()
        compose.onNodeWithContentDescription("Quick actions").performClick()
        compose.onNodeWithText("Overdue rent").performClick()
        compose.waitForIdle()
        assertEquals("industry/attention" to "rent", destination)
        compose.runOnIdle { role.value = "Viewer" }
        compose.onNodeWithText("Website").assertDoesNotExist()
        compose.onNodeWithContentDescription("Quick actions").performClick()
        compose.onNodeWithText("Overdue rent").assertDoesNotExist()
        compose.onNodeWithContentDescription("Close").performClick()
        compose.onNodeWithText("Quick actions").assertDoesNotExist()
    }

    @Test fun compactDarkDockKeepsTouchTargetsAndCartShortcut() {
        val selected = mutableStateOf(Screen.HOME)
        compose.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 2f)) {
                BiasharaTheme(JSONObject().put("theme", "dark")) {
                    val catalog = rememberIndustryCatalog()
                    WorkspaceDock(selected.value, false, catalog.industry("retail"), "", catalog, 3,
                        { selected.value = it }) { _, _ -> }
                }
            }
        }
        compose.onNodeWithText("Home").assertIsSelected()
        compose.onNodeWithText("Stock").assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp).performClick()
        compose.onNodeWithText("Stock").assertIsSelected()
        compose.onNodeWithContentDescription("Resume sale").assert(hasStateDescription("Items in cart · 3")).performClick()
        assertEquals(Screen.NEW_SALE, selected.value)
    }

    @Test fun everyIndustryProvidesSafeShortcutsAndLongPressGoesToTheFirstOne() {
        var shortcut = ""
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                catalog.options.forEach { (id, _) ->
                    val industry = catalog.industry(id)
                    listOf("Owner", "Manager", "Cashier", "Viewer").forEach { role ->
                        val options = catalog.quickActions(industry, role, true, 0)
                        assertTrue(options.isNotEmpty())
                        assertTrue(options.none { it.slug == "website" && role != "Owner" })
                        if (role == "Viewer") assertTrue(catalog.quickActions(industry, role, true, 4).none { it.slug == "sales/new" })
                    }
                }
                WorkspaceDock(Screen.HOME, true, catalog.industry("services"), "Owner", catalog, 0, {}) {
                    slug, _ -> shortcut = slug
                }
            }
        }
        compose.onNodeWithContentDescription("Quick actions").performTouchInput { longClick() }
        compose.waitForIdle()
        assertEquals("bookings/today", shortcut)
        compose.onNodeWithText("Quick actions").assertDoesNotExist()
    }
}
