package com.biashara.app.data

import android.content.Context
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.compose.runtime.*
import com.biashara.app.BuildConfig
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

/** Tokens are encrypted with a non-exportable Android Keystore key; passwords are never saved. */
internal class SessionVault(context: Context) {
    private val prefs = context.getSharedPreferences("biashara_auth", Context.MODE_PRIVATE)
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return (store.getKey("biashara-session", null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder("biashara-session", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    private fun writeValue(value: JSONObject?,name:String) {
        if (value == null) { prefs.edit().remove(name).commit(); return }
        val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key())
        val bytes=cipher.doFinal(value.toString().toByteArray(Charsets.UTF_8))
        check(prefs.edit().putString(name,Base64.encodeToString(cipher.iv+bytes,Base64.NO_WRAP)).commit()) { "Could not securely save your session." }
    }
    private fun readValue(name:String): JSONObject? {
        val raw=prefs.getString(name,null)?:return null
        return try {
            val bytes=Base64.decode(raw,Base64.NO_WRAP);val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes.copyOfRange(0,12)))
            JSONObject(String(cipher.doFinal(bytes.copyOfRange(12,bytes.size)),Charsets.UTF_8))
        } catch (_:Exception) { prefs.edit().remove(name).commit(); null }
    }
    fun write(value:JSONObject?){writeValue(value,"session")}
    fun read()=readValue("session")
    fun writePending(scope:String,value:JSONObject?){writeValue(value,"pending.$scope")}
    fun readPending(scope:String)=readValue("pending.$scope")
    fun upgradePending(scope:String){
        val old=readValue("pending")?:return
        writePending(scope,old)
        writeValue(null,"pending")
    }
    fun readCash(scope:String)=readValue("cash.$scope")?.records("items").orEmpty()
    fun saveCash(scope:String,items:List<JSONObject>)=writeValue(json("items" to JSONArray(items)),"cash.$scope")
}

class BackendException(message: String, val status: Int = 0): Exception(message)

private const val RECOVERY_SESSION_FLAG = "biashara_recovery"

class LiveBackend(context: Context, private val scope: CoroutineScope, private val store: DemoStore) {
    private val vault=SessionVault(context)
    private var session:JSONObject?=null
    private val mutex=Mutex()
    private val refreshMutex = Mutex()
    private var queuedAccountLink: Uri? = null
    var ready by mutableStateOf(false); private set
    var authenticated by mutableStateOf(false); private set
    var workspaceLoaded by mutableStateOf(false); private set
    var hasBusiness by mutableStateOf(false); private set
    var busy by mutableStateOf(false); private set
    var error by mutableStateOf(""); private set
    var notice by mutableStateOf(""); private set
    var recovery by mutableStateOf(false); private set
    var revision by mutableLongStateOf(0); private set
    var slug by mutableStateOf(""); private set
    var role by mutableStateOf(""); private set
    var siteKind by mutableStateOf<String?>(null); private set
    var gate by mutableIntStateOf(0); private set
    private var businessId = ""
    var expenses by mutableStateOf(emptyList<JSONObject>()); private set
    private val cashScope get() = "$accountId.$businessId"
    private var pending:JSONObject?=null
    val hasPending: Boolean get()=pending!=null
    val accountId: String get() = session?.optJSONObject("user")?.optString("id").orEmpty()
    val accountIndustry: String get() = session?.optJSONObject("user")?.optJSONObject("user_metadata")
        ?.optString("industry").orEmpty()
    val accountBusiness: String get() = session?.optJSONObject("user")?.optJSONObject("user_metadata")
        ?.optString("business").orEmpty()
    val accountName: String get() = session?.optJSONObject("user")?.optJSONObject("user_metadata")
        ?.optString("name").orEmpty()
    private suspend fun http(base:String,path:String,method:String="GET",body:JSONObject?=null,token:String?=null,auth:Boolean=false):JSONObject = withContext(Dispatchers.IO) {
        val raw = httpText(base, path, method, body, token, auth)
        if (raw.isBlank()) JSONObject() else JSONObject(raw)
    }

    private fun parseJson(raw: String) = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }

    private fun httpText(
        base: String,
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        token: String? = null,
        auth: Boolean = false,
        accept: String = "application/json",
        image: StorefrontImage? = null,
    ): String {
        val local = BuildConfig.DEBUG && BuildConfig.APPLICATION_ID == "com.biashara.app.local" &&
            base == (if (auth) "http://127.0.0.1:54321" else "http://127.0.0.1:3000")
        require(base.startsWith("https://") || local) {
            "Backend unavailable. Check the Android build configuration."
        }
        val connection=URL(base+path).openConnection() as HttpURLConnection
        try {
            if (local) connection.instanceFollowRedirects = false
            connection.connectTimeout=15000;connection.readTimeout=25000;connection.requestMethod=method
            connection.setRequestProperty("Accept",accept)
            if(auth)connection.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY)
            token?.let { connection.setRequestProperty("Authorization","Bearer $it") }
            if (image != null) {
                connection.instanceFollowRedirects = false
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "multipart/form-data; boundary=${image.boundary}")
                connection.setFixedLengthStreamingMode(image.length)
                connection.outputStream.use(image::writeTo)
            }
            if(body!=null){connection.doOutput=true;connection.setRequestProperty("Content-Type","application/json");connection.outputStream.use{it.write(body.toString().toByteArray(Charsets.UTF_8))}}
            val status=connection.responseCode
            val raw=(if(status in 200..299)connection.inputStream else connection.errorStream)?.bufferedReader()?.use{it.readText()}?:"{}"
            if (status !in 200..299) {
                if(!auth && token!=null && status in listOf(423,428) && base==BuildConfig.API_URL) gate=status
                val result = parseJson(raw)
                throw BackendException(result.optString("error_description", result.optString("msg", result.optString("message", result.optString("error", "Could not complete request ($status).")))), status)
            }
            if (accept == "text/csv" && connection.contentType?.substringBefore(';') != accept) {
                throw BackendException("Could not export work records.")
            }
            return raw
        }finally{connection.disconnect()}
    }
    private suspend fun token(): String = refreshMutex.withLock {
        val current=session?:throw BackendException("Sign in to continue.",401)
        if(current.optLong("expires_at")<=System.currentTimeMillis()/1000+60) {
            try {
                val refreshed=http(BuildConfig.SUPABASE_URL,"/auth/v1/token?grant_type=refresh_token","POST",json("refresh_token" to current.getString("refresh_token")),auth=true)
                if (session !== current) throw BackendException("The signed-in account changed.")
                if (current.optBoolean(RECOVERY_SESSION_FLAG)) refreshed.put(RECOVERY_SESSION_FLAG, true)
                vault.write(refreshed);session=refreshed
            } catch (e: BackendException) {
                if (session === current && e.status in listOf(400, 401)) {
                    clear()
                    throw BackendException("Your session expired. Sign in again.", 401)
                }
                throw e
            }
        }
        session!!.getString("access_token")
    }
    internal suspend fun bankReviewFactor(): Pair<String, String?> {
        val access = token()
        val user = http(BuildConfig.SUPABASE_URL, "/auth/v1/user", token = access, auth = true)
        val factor = user.records("factors").firstOrNull {
            it.optString("factor_type") == "totp" && it.optString("status") == "verified"
        }
        if (factor != null) return factor.getString("id") to null
        val enrolled = http(BuildConfig.SUPABASE_URL, "/auth/v1/factors", "POST",
            json("factor_type" to "totp", "issuer" to "BiasharaOS"), access, true)
        return enrolled.getString("id") to enrolled.getJSONObject("totp").getString("secret")
    }

    internal suspend fun verifyBankReview(factor: String, code: String) = mutex.withLock {
        val access = token()
        val ownerId = session?.optJSONObject("user")?.optString("id")
        val id = java.util.UUID.fromString(factor)
        val path = "/auth/v1/factors/$id"
        val challenge = http(BuildConfig.SUPABASE_URL, "$path/challenge", "POST", json(), access, true)
        val verified = http(BuildConfig.SUPABASE_URL, "$path/verify", "POST",
            json("challenge_id" to challenge.getString("id"), "code" to code), access, true)
        check(authenticated && ownerId != null && session?.optJSONObject("user")?.optString("id") == ownerId &&
            verified.getJSONObject("user").getString("id") == ownerId) { "The signed-in account changed." }
        verified.put("expires_at", System.currentTimeMillis() / 1000 + verified.getLong("expires_in"))
        vault.write(verified)
        session = verified
    }

    suspend fun browseShops(query: String, filter: String, saved: List<String>?, after: String?): JSONObject {
        val params = android.net.Uri.Builder()
            .appendQueryParameter("q", query)
            .appendQueryParameter("filter", filter)
        if (saved != null) params.appendQueryParameter("saved", saved.joinToString(","))
        if (after != null) params.appendQueryParameter("after", after)
        return http(BuildConfig.API_URL, "/api/shops?${params.build().encodedQuery}")
    }

    suspend fun uploadStorefrontImage(resolver: android.content.ContentResolver, uri: Uri): String =
        withContext(Dispatchers.IO) {
            require(uri.scheme == "content") { "Choose a photo from your device." }
            val mime = resolver.getType(uri)
            val file = resolver.openInputStream(uri)?.use { readStorefrontImage(mime, it) }
                ?: throw IllegalArgumentException("Could not read this photo.")
            val result = httpText(BuildConfig.API_URL, "/api/storefront-media", "POST", token = token(), image = file)
            JSONObject(result).getString("path")
        }

    suspend fun setupGuide() = http(BuildConfig.API_URL, "/api/getting-started", token = token())
    suspend fun storefront(command: JSONObject? = null) =
        http(BuildConfig.API_URL, "/api/storefront", if (command == null) "GET" else "POST", command, token())

    suspend fun customerAccess(command: JSONObject? = null) =
        http(BuildConfig.API_URL, "/api/customer-access", if (command == null) "GET" else "POST", command, token())

    suspend fun rentRoll(export: Boolean = false) =
        http(BuildConfig.API_URL, "/api/industry?view=" + if (export) "rent-roll" else "apartments", token = token())

    suspend fun industrySummary() =
        http(BuildConfig.API_URL, "/api/industry?view=summary", token = token())

    suspend fun industryRecords(command: JSONObject? = null) =
        http(BuildConfig.API_URL, "/api/industry", if (command == null) "GET" else "POST", command, token())

    private suspend fun api(body:JSONObject?=null)=http(BuildConfig.API_URL,"/api/workspace",if(body==null)"GET" else "POST",body,token())
    private fun clear() {
        gate = 0
        businessId = ""
        expenses = emptyList()
        session = null
        vault.write(null)
        authenticated = false
        workspaceLoaded = false
        recovery = false
        hasBusiness = false
        pending = null
        store.clearLive()
        revision = 0
        slug = ""
        role = ""
        siteKind = null
    }
    fun start() {
        scope.launch {
            busy = true
            try {
                session = vault.read()
                if (session != null) {
                    vault.upgradePending(accountId)
                    pending = vault.readPending(accountId)
                    authenticated = true
                    recovery = session?.optBoolean(RECOVERY_SESSION_FLAG) == true
                    if (!recovery) load()
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = if (e is BackendException) e.message ?: "Could not reconnect."
                    else "Connection unavailable. Please try again."
            } finally {
                ready = true
                busy = false
                openQueuedAccountLink()
            }
        }
    }

    fun action(block: suspend () -> Unit) {
        if (busy) return
        scope.launch {
            busy = true
            error = ""
            notice = ""
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = if (e is BackendException || e is IllegalArgumentException) {
                    e.message ?: "Please check your details."
                } else {
                    "Connection unavailable. Please try again."
                }
            } finally {
                busy = false
                ready = true
                openQueuedAccountLink()
            }
        }
    }
    suspend fun signIn(email:String,password:String){
        val result=http(BuildConfig.SUPABASE_URL,"/auth/v1/token?grant_type=password","POST",json("email" to email.trim(),"password" to password),auth=true)
        vault.write(result);session=result;authenticated=true;load()
    }
    suspend fun signUp(email:String,password:String,name:String){
        val result=http(BuildConfig.SUPABASE_URL,"/auth/v1/signup?redirect_to=biasharaos%3A%2F%2Fauth%2Fcallback","POST",json("email" to email.trim(),"password" to password,"data" to json("name" to name.trim())),auth=true)
        if(result.has("access_token")){vault.write(result);session=result;authenticated=true;load()}else notice="Check your email to confirm your account, then sign in."
    }
    suspend fun resendConfirmation(email: String) {
        http(BuildConfig.SUPABASE_URL, "/auth/v1/resend?redirect_to=biasharaos%3A%2F%2Fauth%2Fcallback", "POST",
            json("type" to "signup", "email" to email.trim()), auth = true)
        notice = "If your account needs confirmation, a new link is on its way."
    }
    suspend fun forgot(email:String){http(BuildConfig.SUPABASE_URL,"/auth/v1/recover?redirect_to=biasharaos%3A%2F%2Fauth%2Fcallback","POST",json("email" to email.trim()),auth=true);notice="If this account exists, a password reset link will arrive by email."}
    suspend fun resetPassword(password: String) {
        http(BuildConfig.SUPABASE_URL, "/auth/v1/user", "PUT", json("password" to password), token(), true)
        val recovered = session ?: throw BackendException("Sign in with your new password.")
        val updated = JSONObject(recovered.toString())
        updated.remove(RECOVERY_SESSION_FLAG)
        vault.write(updated)
        session = updated
        recovery = false
        notice = "Password updated."
        load()
    }

    fun handleLink(uri: Uri?) {
        if (uri?.scheme != "biasharaos" || uri.host != "auth" || uri.path != "/callback") return
        queuedAccountLink = uri
        openQueuedAccountLink()
    }

    private fun openQueuedAccountLink() {
        if (!ready || busy) return
        val uri = queuedAccountLink ?: return
        queuedAccountLink = null
        action {
            val parts = Uri.parse("https://callback/?" + (uri.encodedFragment ?: uri.encodedQuery ?: ""))
            val access = parts.getQueryParameter("access_token")?.takeIf(String::isNotBlank)
                ?: throw BackendException("This account link expired. Request a new one.")
            val refresh = parts.getQueryParameter("refresh_token")?.takeIf(String::isNotBlank)
                ?: throw BackendException("Incomplete account link. Request a new one.")
            val user = http(BuildConfig.SUPABASE_URL, "/auth/v1/user", token = access, auth = true)
            val currentUser = session?.optJSONObject("user")?.optString("id")
            if (!currentUser.isNullOrBlank() && currentUser != user.getString("id")) {
                throw BackendException("Sign out before opening an account link for another email address.")
            }
            val isRecovery = parts.getQueryParameter("type") == "recovery"
            val expiresAt = System.currentTimeMillis() / 1000 +
                (parts.getQueryParameter("expires_in")?.toLongOrNull() ?: 3600).coerceIn(0, 86_400)
            val value = json("access_token" to access, "refresh_token" to refresh, "expires_at" to expiresAt, "user" to user)
            if (isRecovery) value.put(RECOVERY_SESSION_FLAG, true)
            vault.write(value)
            session = value
            authenticated = true
            recovery = isRecovery
            if (!isRecovery) load()
        }
    }
    suspend fun centre(body:JSONObject?=null) =
        http(BuildConfig.API_URL,"/api/centre",if(body==null)"GET" else "POST",body,token())
    suspend fun revokeOthers() {
        http(BuildConfig.SUPABASE_URL,"/auth/v1/logout?scope=others","POST",json(),token(),true)
    }
    fun queueCash(name:String,amount:Double) {
        require(name.isNotBlank() && name.length<=120 && amount>0 && amount<=1e9 && businessId.isNotBlank() && accountId.isNotBlank()) { "Check amount and description." }
        val today = java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.US).apply { timeZone=java.util.TimeZone.getTimeZone("Africa/Nairobi") }.format(java.util.Date())
        val entry=json("requestId" to UUID.randomUUID().toString(),"businessId" to businessId,
            "command" to json("type" to "addExpense","expense" to json("name" to name.trim(),"date" to today,"amount" to amount,"method" to "Cash","category" to "Other")))
        val items=expenses+entry
        vault.saveCash(cashScope,items)
        expenses=items
    }
    suspend fun syncCash() = mutex.withLock {
        val key=cashScope
        while(expenses.isNotEmpty() && key==cashScope && pending==null){
            val request=JSONObject(expenses.first().toString()).put("revision",revision)
            val response=try { api(request) } catch(e:BackendException){
                if(e.status==409)load()
                throw e
            }
            if(key!=cashScope)return@withLock
            vault.saveCash(key,expenses.drop(1))
            accept(response.getJSONObject("workspace"))
        }
    }
    suspend fun load() {
        val response = try { api() } catch(e:BackendException){
            if (e.status in listOf(428,423)) gate=e.status
            throw e
        }
        gate=0
        if (!response.has("workspace")) throw BackendException("Could not load your business. Try again.")
        accept(if (response.isNull("workspace")) null else response.getJSONObject("workspace"))
    }
    suspend fun identityVerification(action: String? = null, company: Boolean = false, legalStructure: String? = null): JSONObject {
        val body = action?.let { json("action" to it) }
        if (legalStructure != null) body?.put("legalStructure", legalStructure)
        val path = if (company) "/api/company-verification" else "/api/identity-verification"
        return http(BuildConfig.API_URL, path, if (body == null) "GET" else "POST", body, token())
    }
    suspend fun paymentSettlement(details: JSONObject? = null): JSONObject =
        http(BuildConfig.API_URL, "/api/payments/settlement", if (details == null) "GET" else "POST", details, token())
    suspend fun directPayments(details: JSONObject? = null): JSONObject =
        http(BuildConfig.API_URL, "/api/payments/direct", if (details == null) "GET" else "POST", details, token())
    suspend fun subscription(plan: String? = null): JSONObject =
        http(
            BuildConfig.API_URL, "/api/subscription", if (plan == null) "GET" else "POST",
            plan?.let { json("plan" to it) }, token(),
        )
    suspend fun planCheckout(plan: String?, periodEnd: String?): JSONObject =
        http(BuildConfig.API_URL, "/api/subscription", "POST",
            if (plan == null) json("action" to "refresh")
            else json("action" to "checkout", "plan" to plan, "periodEndsAt" to (periodEnd ?: JSONObject.NULL)),
            token())
    suspend fun paymentActivity(status: String = "all", order: String = "", before: Int? = null): JSONObject {
        val query = Uri.Builder().appendQueryParameter("status", status)
        if (order.isNotEmpty()) query.appendQueryParameter("order", order)
        if (before != null) query.appendQueryParameter("before", before.toString())
        return http(BuildConfig.API_URL, "/api/payments/activity?${query.build().encodedQuery}", token = token())
    }
    suspend fun checkOnlinePayment(order: Int) {
        http(BuildConfig.API_URL, "/api/payments/activity", "POST", json("order" to order), token())
    }
    suspend fun financialOverview(days: Int): JSONObject =
        http(BuildConfig.API_URL, "/api/financial-overview?days=$days", token = token())
    suspend fun sectorWork(sector: String, page: Int = 0, command: JSONObject? = null): JSONObject {
        val query = Uri.Builder()
            .appendQueryParameter("sector", sector)
            .appendQueryParameter("page", page.toString())
        val path = if (command == null) "/api/sector-work?${query.build().encodedQuery}" else "/api/sector-work"
        return http(BuildConfig.API_URL, path, if (command == null) "GET" else "POST", command, token())
    }
    suspend fun sectorRecords(workId: String, page: Int = 0, command: JSONObject? = null): JSONObject {
        val query = Uri.Builder()
            .appendQueryParameter("workId", workId)
            .appendQueryParameter("page", page.toString())
        val path = if (command == null) "/api/sector-records?${query.build().encodedQuery}" else "/api/sector-records"
        return http(BuildConfig.API_URL, path, if (command == null) "GET" else "POST", command, token())
    }
    suspend fun sectorRecordsCsv(workId: String): String {
        val query = Uri.Builder()
            .appendQueryParameter("workId", workId)
            .appendQueryParameter("format", "csv")
            .build().encodedQuery
        val accessToken = token()
        return withContext(Dispatchers.IO) {
            httpText(BuildConfig.API_URL, "/api/sector-records?$query", token = accessToken, accept = "text/csv")
        }
    }
    suspend fun customerService(customer: Int, page: Int = 0, command: JSONObject? = null): JSONObject {
        val path = if (command == null) "/api/customer-service?customer=$customer&page=$page" else "/api/customer-service"
        return http(BuildConfig.API_URL, path, if (command == null) "GET" else "POST", command, token())
    }
    suspend fun settlementStatements(exceptions: Boolean = false, after: String? = null, command: JSONObject? = null): JSONObject {
        val query = Uri.Builder().appendQueryParameter("exceptions", exceptions.toString())
        if (after != null) query.appendQueryParameter("after", after)
        val path = if (command == null) "/api/settlements?${query.build().encodedQuery}" else "/api/settlements"
        return http(BuildConfig.API_URL, path, if (command == null) "GET" else "POST", command, token())
    }
    suspend fun supplierExchange(
        search: String = "", supplierAfter: String? = null, page: Int = 0,
        exchange: String? = null, command: JSONObject? = null,
    ): JSONObject {
        val query = Uri.Builder().appendQueryParameter("search", search).appendQueryParameter("page", page.toString())
        if (supplierAfter != null) query.appendQueryParameter("supplierAfter", supplierAfter)
        if (exchange != null) query.appendQueryParameter("exchange", exchange)
        val path = if (command == null) "/api/supplier-exchange?${query.build().encodedQuery}" else "/api/supplier-exchange"
        return http(BuildConfig.API_URL, path, if (command == null) "GET" else "POST", command, token())
    }
    private fun accept(workspace: JSONObject?) {
        if (workspace == null) {
            store.clearLive()
            revision = 0
            slug = ""
            role = ""
        } else {
            val nextRevision = workspace.getLong("revision")
            val nextSlug = workspace.getString("slug")
            val nextRole = workspace.getString("role")
            store.restoreLive(workspace.getJSONObject("state"))
            revision = nextRevision
            slug = nextSlug
            role = nextRole
        }
        pending=vault.readPending(accountId)
        businessId=workspace?.optString("businessId").orEmpty()
        expenses=if(businessId.isBlank())emptyList() else vault.readCash(cashScope)
        siteKind = workspace?.optString("siteKind")?.takeIf { it == "shop" || it == "website" }
        hasBusiness = workspace != null
        workspaceLoaded = true
    }
    suspend fun createBusiness(name:String,business:String,location:String,type:String){accept(api(json("type" to "createBusiness","profile" to json("name" to name.trim(),"business" to business.trim(),"location" to location.trim(),"type" to type))).getJSONObject("workspace"))}
    suspend fun signOut() {
        if (pending != null && gate==0 && workspaceLoaded) throw BackendException("Retry the unconfirmed request before signing out.")
        try {
            http(BuildConfig.SUPABASE_URL, "/auth/v1/logout", "POST", json(), token(), true)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Clear the local session even when remote logout is unavailable.
        }
        clear()
    }
    private fun draft()=store.operations.state.let {o->json("cart" to JSONObject(store.cart.mapKeys{it.key.toString()}),"customer" to o.optString("customer","Walk-in customer"),"discount" to o.optLong("discount"),"discountKind" to o.optString("discountKind","percent"),"promotion" to o.optString("promotion"),"redeem" to o.optInt("redeem"))}
    suspend fun command(command:JSONObject):JSONObject=mutex.withLock {
        if (pending != null) throw BackendException("Retry the previous unconfirmed request first.")
        pending=json("businessId" to businessId,"requestId" to UUID.randomUUID().toString(),"revision" to revision,"command" to command,"draft" to draft())
        try{vault.writePending(accountId,pending)}catch(e:Exception){pending=null;throw e}
        sendPending()
    }
    private suspend fun sendPending():JSONObject {
        try{val response=api(pending?:throw BackendException("No request to retry."));pending=null;vault.writePending(accountId,null);accept(response.getJSONObject("workspace"));val result=response.getJSONObject("result");store.operations.confirmedId(result.optInt("id"));notice=result.optString("message","Saved to your business.");return result}
        catch(e:BackendException){if(e.status in 400..499 && e.status !in listOf(401,408,423,428,429)){pending=null;vault.writePending(accountId,null);if(e.status==409)load()};throw e}
    }
    fun retry(){action{sendPending()}}
    fun perform(action:String,values:Map<String,String> = emptyMap(),done:()->Unit={}){this.action{command(nativeCommand(action,values,store));done()}}
}
