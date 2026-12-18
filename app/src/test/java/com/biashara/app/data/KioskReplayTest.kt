package com.biashara.app.data

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class KioskReplayTest {
    @Test fun nativeWorkspaceMatchesTheSanitizedLocalWebKiosk() {
        // Snapshot produced by web/tests/prelaunch-kiosk.mjs after register close.
        val raw = checkNotNull(javaClass.getResourceAsStream("/kiosk-replay.json")).bufferedReader().use { it.readText() }
        val state = JSONObject(raw)
        val operations = state.getJSONObject("operations")
        // Keep the day report deterministic when this test runs on another date.
        operations.records("receipts").forEach { it.put("date", todayLocal()) }
        val store = DemoStore(real=true)
        store.restoreLive(state)
        assertEquals(3, store.products.single().stock)
        assertEquals(2, store.report().receipts.size)
        assertEquals(20000L, store.report().sales)
        assertEquals(8000L, store.report().profit)
        val register = store.operations.state.records("registers").single()
        assertEquals(30000L, register.getLong("expected"))
        assertEquals(register.getLong("expected"), register.getLong("counted"))
        val order = store.operations.state.records("deliveries").single()
        val confirmation = nativeCommand("orderPaid",mapOf(
            "id" to order.getInt("id").toString(),"method" to "M-Pesa",
            "reference" to "ABCD123456","received" to "100.00",
        ),store)
        val payment=store.report().receipts.single { it.getInt("id")==order.getInt("receiptId") }.records("payments").single()
        assertEquals(payment.getLong("amount"),confirmation.getLong("received"))
        assertEquals(payment.getString("reference"),confirmation.getString("reference"))
        assertEquals("Delivered",order.getString("status"))
        assertTrue(order.getBoolean("paid"))
    }
}
