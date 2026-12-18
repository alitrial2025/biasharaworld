package com.biashara.app

import com.biashara.app.ui.RepaymentTerms
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BorrowingTest {
    @Test fun compareRepaymentsInMinorUnits() {
        assertEquals(5450000L, RepaymentTerms("9000","6","500").total(5000000))
        assertEquals(5640000L, RepaymentTerms("4700","12","").total(5000000))
        assertEquals(1004L, RepaymentTerms("5.01","2","0.02").total(1001))
        for (months in listOf("0","361","2.5","-1")) assertNull(RepaymentTerms("10",months,"0").total(1000))
        for (bad in listOf("1e5","-1","-0.01","10.331","0","")) assertNull(RepaymentTerms(bad,"3","0").total(1000))
        assertNull(RepaymentTerms("1","2","-5").total(200))
        assertNull(RepaymentTerms("1","2","0").total(500))
    }
}
