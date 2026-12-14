package com.biashara.app

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.mutableStateOf
import com.biashara.app.data.DemoStore
import com.biashara.app.ui.BiasharaTheme
import com.biashara.app.ui.WorkspaceSearchScreen
import com.biashara.app.ui.LiveIndustryHome
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.performTextReplacement
import com.biashara.app.ui.rememberIndustryCatalog
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import com.biashara.app.data.json
import com.biashara.app.ui.IndustryRecordsScreen
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w393dp-h852dp-xhdpi")
class IndustryRecordsUiTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun searchPreservesProductAndCustomerAndFiltersPrivilegedDestinations() {
        val store = DemoStore()
        val item = store.products.first()
        val customer = store.customers.first()
        var destination = "" to ""
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                val industry = catalog.industry("retail")
                WorkspaceSearchScreen(store, catalog, industry, "Cashier") { slug, query ->
                    destination = slug to query
                }
            }
        }
        val search = compose.onNode(hasSetTextAction())
        search.performTextReplacement(item.barcode)
        compose.onNodeWithText(item.sku, substring = true).performClick()
        assertEquals("inventory" to item.sku, destination)
        search.performTextReplacement(customer.name.take(4))
        compose.onNodeWithText(customer.name).performClick()
        assertEquals("customers" to customer.name, destination)
        search.performTextReplacement("verification")
        compose.onNodeWithText("Owner identity verification").assertDoesNotExist()
        search.performTextReplacement("subscription")
        compose.onNodeWithText("Plan and subscription").assertIsDisplayed()
    }

    @Test
    fun homeShowsDailyWorkForTheCurrentIndustryAndRole() {
        val store = DemoStore(real = true)
        val industry = mutableStateOf("retail")
        val role = mutableStateOf("Cashier")
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                LiveIndustryHome(store, catalog, catalog.industry(industry.value), role.value) { _, _ -> }
            }
        }
        compose.onNodeWithText("Record a sale").assertIsDisplayed()
        compose.onNodeWithText("Cash register").assertIsDisplayed()
        compose.onNodeWithText("Shop builder").assertDoesNotExist()
        compose.runOnIdle {
            industry.value = "online"
            role.value = "Viewer"
        }
        compose.onNodeWithText("Orders in fulfilment").assertIsDisplayed()
        compose.onNodeWithText("Cash register").assertDoesNotExist()
        compose.onNodeWithText("Shop builder").assertDoesNotExist()
        compose.runOnIdle { role.value = "Owner" }
        compose.onNodeWithText("Shop builder").assertIsDisplayed()
        compose.runOnIdle {
            industry.value = "education"
            role.value = "Viewer"
        }
        compose.onNodeWithText("Workspace tools").assertIsDisplayed()
        compose.onNodeWithText("Customers").assertIsDisplayed()
        compose.onNodeWithText("Attendance to mark").assertDoesNotExist()
    }

    @Test
    fun industryWorkQueuesOpenTheCorrectModuleAndRespectRoles() {
        val store = DemoStore(real = true)
        var destination = "" to ""
        val role = mutableStateOf("Manager")
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                LiveIndustryHome(store, catalog, catalog.industry("retail"), role.value) { slug, module ->
                    destination = slug to module
                }
            }
        }
        compose.onNodeWithText("Customer holds").performClick()
        assertEquals("industry" to "customer-holds", destination)
        compose.onNodeWithText("Supplier returns").assertExists()
        compose.onNodeWithText("Table reservations").assertDoesNotExist()
        compose.runOnIdle { role.value = "Cashier" }
        compose.onNodeWithText("Customer holds").assertDoesNotExist()
    }

    @Test
    fun apartmentPortfolioIsAvailableToPropertyManagersOnly() {
        val store = DemoStore(real = true)
        var route = "" to ""
        val role = mutableStateOf("Manager")
        compose.setContent {
            BiasharaTheme {
                val catalog = rememberIndustryCatalog()
                LiveIndustryHome(store, catalog, catalog.industry("real-estate"), role.value) { slug, module ->
                    route = slug to module
                }
            }
        }
        compose.onNodeWithText("Apartment rent roll").performClick()
        assertEquals("industry" to "apartments", route)
        compose.runOnIdle { role.value = "Viewer" }
        compose.onNodeWithText("Apartment rent roll").assertDoesNotExist()
    }

    @Test
    fun managerSeesWorkSummaryAndCanLoadMoreRecords() {
        val fields = JSONArray()
            .put(json("key" to "description", "label" to "Description", "kind" to "text", "required" to true))
            .put(json("key" to "amount", "label" to "Amount (KES)", "kind" to "money", "required" to true))
        val types = JSONArray()
            .put(json("id" to "admin_record", "label" to "Owner record", "fields" to JSONArray(), "ownerOnly" to true))
            .put(json("id" to "trip_cost", "label" to "Trip cost", "fields" to fields))
        val pages = mutableListOf<Int>()
        val workId = UUID.randomUUID().toString()
        val first = UUID.randomUUID().toString()
        val second = UUID.randomUUID().toString()

        compose.setContent {
            MaterialTheme {
                IndustryRecordsScreen(
                    workId = workId,
                    workTitle = "Delivery run",
                    sector = "transport",
                    role = "Manager",
                    requestRecords = { page, command ->
                        check(command == null)
                        pages += page
                        val entry = json(
                            "id" to if (page == 0) first else second,
                            "type" to "trip_cost",
                            "values" to json("description" to if (page == 0) "Fuel" else "Toll", "amount" to "45.75"),
                            "createdAt" to "2026-12-04T09:00:00Z",
                            "voidedAt" to JSONObject.NULL,
                        )
                        json(
                            "types" to types,
                            "records" to JSONArray().put(entry),
                            "summary" to JSONArray().put(json("label" to "Trip costs", "value" to "KES 91.50")),
                            "nextPage" to if (page == 0) 1 else JSONObject.NULL,
                        )
                    },
                    requestCsv = { error("No export was requested") },
                    onBack = {},
                )
            }
        }

        compose.onNodeWithText("Work records").assertIsDisplayed()
        compose.onNodeWithText("KES 91.50").assertIsDisplayed()
        compose.onNodeWithText("Owner record").assertDoesNotExist()
        val list = compose.onNode(hasScrollToIndexAction())
        list.performScrollToNode(hasText("Fuel"))
        compose.onNodeWithText("Fuel").assertIsDisplayed()
        list.performScrollToNode(hasText("Load more"))
        compose.onNodeWithText("Load more").performClick()
        list.performScrollToNode(hasText("Toll"))
        compose.onNodeWithText("Toll").assertIsDisplayed()
        compose.runOnIdle { assertEquals(listOf(0, 1), pages) }
    }
}
