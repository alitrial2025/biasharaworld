package com.biashara.app

import androidx.compose.material3.MaterialTheme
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
