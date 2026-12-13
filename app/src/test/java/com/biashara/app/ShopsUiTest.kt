package com.biashara.app

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import com.biashara.app.ui.BiasharaTheme
import com.biashara.app.data.readStorefrontImage
import com.biashara.app.ui.ShopsScreen
import com.biashara.app.ui.ShopProfileFields
import com.biashara.app.ui.Page
import com.biashara.app.ui.rememberIndustryCatalog
import com.biashara.app.ui.editedShopDraft
import com.biashara.app.ui.shopProfile
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w393dp-h852dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ShopsUiTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun photoUploadMatchesTheShopImageFormAndRejectsOversizeFiles() {
        val image = readStorefrontImage("image/png", "pixels".byteInputStream())
        val output = java.io.ByteArrayOutputStream()
        image.writeTo(output)
        assertEquals(image.length, output.size())
        val body = output.toString("UTF-8")
        assertEquals(true, body.contains("name=\"image\""))
        assertEquals(true, body.endsWith("image/png\r\n\r\npixels\r\n--${image.boundary}--\r\n"))
        for ((type, data) in listOf("image/jpeg" to ByteArray(2500001), "text/plain" to ByteArray(1))) {
            val error = runCatching { readStorefrontImage(type, data.inputStream()) }.exceptionOrNull()
            assertEquals(true, error is IllegalArgumentException)
        }
    }

    @Test
    fun editShopWithoutOverwritingWebDetails() {
        val setup = JSONObject("""{"username":"zuri-studio","draft":{"name":"Zuri Studio","fee":14550,
          "cover":"https://example.com/cover.webp","productDetails":{"7":{"description":"Handwoven"}},
          "fulfillment":"delivery","template":"market","palette":"forest","showServices":false}}""")
        val original = shopProfile(setup)
        assertEquals("145.50", original["fee"])
        val edits = original + mapOf("fee" to "75.25", "palette" to "clay", "showServices" to "true")
        val draft = editedShopDraft(setup, edits, "selected", setOf(7))
        assertEquals("clay", draft.getString("palette"))
        assertEquals(7525, draft.getInt("fee"))
        assertEquals(7, draft.getJSONArray("products").getInt(0))
        assertEquals(true, draft.getBoolean("showServices"))
        assertEquals("Handwoven", draft.getJSONObject("productDetails").getJSONObject("7").getString("description"))
        assertEquals("https://example.com/cover.webp", draft.getString("cover"))
        assertEquals(14550, setup.getJSONObject("draft").getInt("fee"))
    }

    @Test
    fun websiteEditorHasContactFieldsAndNoFulfilment() {
        val setup = JSONObject("""{"username":"kito","draft":{"kind":"website","template":"studio",
            "location":"Nairobi","actionLabel":"Apply","actionUrl":"https://example.org/apply"}}""")
        val profile = shopProfile(setup)
        var colour = ""
        compose.setContent {
            val catalog = rememberIndustryCatalog()
            val services = catalog.industry("Professional services")
            check(services.siteKind == "website")
            check(services.allows("website", "Owner") && !services.allows("online-shop", "Owner"))
            check(!services.allows("website", "Manager"))
            check(catalog.industry("Retail shop").siteKind == "shop")
            val online = catalog.industry("online", "website")
            check(online.shortcuts("Owner").contains("website"))
            check(catalog.dailyActions(online, "Owner")!!.any { it.slug == "website" })
            check(catalog.search(online, "Owner", "builder").single().slug == "website")
            check(catalog.search(online, "Viewer", "builder").isEmpty())
            check(catalog.search(catalog.industry("services", "shop"), "Owner", "builder").single().slug == "online-shop")
            BiasharaTheme { Page { ShopProfileFields(profile, false, false, JSONArray()) { key, value -> if (key == "palette") colour = value } } }
        }
        compose.onNodeWithText("Website username").assertExists()
        compose.onNodeWithText("Ocean").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("ocean", colour) }
        compose.onNodeWithText("Button link (HTTPS)").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Delivery fee (KES)").assertDoesNotExist()
        val draft = editedShopDraft(setup, profile, "all", setOf(7))
        assertEquals("off", draft.getString("catalog"))
        assertEquals(0, draft.getJSONArray("products").length())
        assertEquals("https://example.org/apply", draft.getString("actionUrl"))
    }

    @Test
    fun browseFilterSaveAndRemoveShop() {
        var handles: List<String>? = null
        var facet = ""
        compose.setContent {
            BiasharaTheme {
                ShopsScreen(back = {}, load = { _, filter, saved, _ ->
                    handles = saved
                    facet = filter
                    val shop = JSONObject("""{"name":"Zuri Studio","username":"zuri-studio","palette":"clay",
                        "headline":"Handwoven baskets and homeware","products":14,"fulfillment":"pickup"}""")
                    JSONObject().put("shops", JSONArray().put(shop))
                })
            }
        }
        compose.onNodeWithText("Zuri Studio").assertIsDisplayed()
        compose.runOnIdle {
            val view = compose.activity.window.decorView
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(android.graphics.Canvas(bitmap))
            val dir = File("build/outputs/ui-previews").apply { mkdirs() }
            File(dir, "shops.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            bitmap.recycle()
        }
        compose.onNodeWithText("Pickup").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("pickup", facet) }
        compose.onNodeWithContentDescription("Save shop").performClick()
        compose.onNodeWithText("Saved").performClick()
        compose.runOnIdle { assertEquals(listOf("zuri-studio"), handles) }
        compose.onNodeWithContentDescription("Unsave shop").performClick()
        compose.onNodeWithText("No saved shops yet").assertIsDisplayed()
        compose.onNodeWithText("Browse all shops").performClick()
        compose.onNodeWithText("Zuri Studio").assertIsDisplayed()
        compose.runOnIdle { assertEquals("all", facet) }
    }
}
