package com.biashara.app

import com.biashara.app.ui.isProviderPage
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProviderBrowserTest {
    @Test fun verificationAndBillingOnlyOpenTheirOwnHostedPages() {
        val host = "checkout.paystack.com"
        assertTrue(isProviderPage("https://$host/session", host))
        assertTrue(isProviderPage("https://verify.didit.me/session", "verify.didit.me"))
        assertFalse(isProviderPage("https://verify.didit.me/session", host))
        assertFalse(isProviderPage("http://$host/session", host))
        assertFalse(isProviderPage("https://$host.other.invalid/", host))
        assertFalse(isProviderPage("https://other.invalid@$host/", host))
        assertFalse(isProviderPage("not a URL", host))
    }
}
