package com.biashara.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import com.biashara.app.BuildConfig
import com.biashara.app.data.*
import org.json.JSONObject

@Composable
internal fun FactorPanel(backend: LiveBackend, challenge:Boolean, done:suspend ()->Unit) {
    var factor by remember { mutableStateOf<Pair<String,String?>?>(null) }
    var code by remember { mutableStateOf("") }
    val uri=LocalUriHandler.current
    SurfaceCard {
        Eyebrow("Account security")
        AppText(if(challenge)"Verify your sign-in" else "Ask for an authenticator code on each new sign-in.",style=MaterialTheme.typography.titleLarge)
        factor?.second?.let {
            AppText("Add this private key to an authenticator app. Keep an encrypted backup.")
            SelectionContainer { AppText(it) }
        }
        if(!challenge && factor==null) PrimaryButton("Set up two-step verification",{backend.action { factor=backend.bankReviewFactor() }},enabled=!backend.busy)
        else {
            OutlinedTextField(code,{code=it.filter(Char::isDigit).take(6)},label={AppText("Six-digit code")},singleLine=true)
            PrimaryButton("Verify code",{
                backend.action {
                    val id=factor?.first?:backend.bankReviewFactor().first
                    backend.verifyBankReview(id,code)
                    code=""
                    factor=null
                    done()
                }
            }, enabled=!backend.busy && code.length==6)
        }
        if(challenge){
            if(backend.error.isNotBlank())AppText(backend.error)
            TextButton(onClick={uri.openUri(BuildConfig.API_URL+"/contact")}){AppText("Lost your authenticator? Get help")}
            TextButton(onClick={backend.action { backend.signOut() }}){AppText("Sign out")}
        }
    }
}

@Composable
internal fun CentreAlerts(backend:LiveBackend,open:(String,String)->Unit){
    var text by remember { mutableStateOf("") }
    LaunchedEffect(backend.accountId,backend.revision){
        try{
            val data=backend.centre()
            val seen=data.optString("seen")
            val alerts=data.records("alerts")
            val news=data.records("notices").count { it.optString("created_at")>seen }+
                data.records("cases").count { !it.isNull("reply")&&it.optString("updated_at")>seen }
            text=when{
                alerts.isNotEmpty()->alerts.first().getString("text")
                news>0->"$news new account updates"
                else->""
            }
        }catch(e:kotlinx.coroutines.CancellationException){throw e}
        catch(_:Exception){text=""}
    }
    if(text.isNotEmpty())TextButton(onClick={open("centre","")}){AppText("$text  ↗",color=Green)}
}

@Composable
internal fun CentreScreen(backend:LiveBackend,back:()->Unit,open:(String,String)->Unit){
    var result by remember(backend.accountId){mutableStateOf<JSONObject?>(null)}
    val uri=LocalUriHandler.current
    var promo by remember { mutableStateOf("") }
    var friend by remember { mutableStateOf("") }
    var topic by remember { mutableStateOf("Support") }
    var message by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    val available=!backend.busy
    fun send(body:JSONObject?=null){
        backend.action {
            if(body!=null){
                backend.centre(body)
                when(body.optString("action")){
                    "ticket"->message=""
                    "confirm","cancel"->confirm=""
                    "redeem"->promo=""
                    "refer"->friend=""
                }
            }
            result=backend.centre()
        }
    }
    LaunchedEffect(backend.accountId){
        try{result=backend.centre()}catch(e:kotlinx.coroutines.CancellationException){throw e}
        catch(_:Exception){error="Could not load account details. Tap Refresh."}
    }
    Page {
        PageTitle("Account centre",onBack=if(backend.gate==423)null else back)
        TextButton(onClick={send()},enabled=available){AppText("Refresh account")}
        if(backend.error.isNotBlank())AppText(backend.error)
        if(result==null&&error.isNotBlank())AppText(error)
        result?.let { data->
            val owner=data.optBoolean("owner")
            if(data.optBoolean("suspended"))AppText("Access suspended. Send a support request to appeal.")
            else SurfaceCard {
                Eyebrow("Reminders & news")
                val alerts=data.records("alerts")
                val news=data.records("notices")
                if(alerts.isEmpty()&&news.isEmpty())AppText("You’re all caught up.")
                alerts.forEach{item->
                    val path=item.getString("path")
                    TextButton(onClick={open(path.substringBefore("?"),path.substringAfter("module=",""))}){AppText(item.getString("text")+" ↗")}
                }
                news.forEach{AppText(it.getString("message"))}
                TextButton(onClick={send(json("action" to "seen"))},enabled=available){AppText("Mark updates read")}
            }
            if(owner)SurfaceCard {
                Eyebrow("Founding Merchants")
                AppText("Sponsored Growth",style=MaterialTheme.typography.titleLarge)
                val grant=data.optJSONObject("grant")
                if(grant!=null)AppText(grant.getJSONObject("platform_campaigns").getString("sponsor")+" · until "+grant.getString("ends_at").take(10))
                else{
                    AppText("Redeem a sponsor code for six months of Growth. One per business and owner.")
                    OutlinedTextField(promo,{promo=it.trim().take(24)},label={AppText("Sponsor code")})
                    PrimaryButton("Redeem",{send(json("action" to "redeem","code" to promo))},enabled=available&&promo.length==24)
                }
                TextButton(onClick={open("subscription","")}){AppText("Plan and billing ↗")}
                AppText("Earn 14 days of Growth per approved referral. New businesses have 30 days to apply.")
                if(data.isNull("code")) TextButton(onClick={send(json("action" to "invite"))}){AppText("Get referral code")}
                else SelectionContainer{AppText(data.getString("code")+" · "+data.optInt("rewards")+" approved")}
                if(data.isNull("referral")){
                    OutlinedTextField(friend,{friend=it.trim().take(16)},label={AppText("Friend’s referral code")})
                    TextButton(onClick={send(json("action" to "refer","code" to friend))},enabled=available&&friend.length==16){AppText("Apply referral")}
                }else AppText("Referral · "+data.getString("referral"))
            }
        }
        if(backend.role in listOf("Owner","Manager") && backend.gate==0)SurfaceCard {
            Eyebrow("Offline cash expenses")
            AppText("Record a cash expense under Other. Pending entries are encrypted on this device and retry while the workspace is open.")
            OutlinedTextField(description,{description=it.take(120)},label={AppText("Description")})
            OutlinedTextField(amount,{amount=it.take(13)},label={AppText("Amount in KES")})
            PrimaryButton("Record expense",{
                backend.action{
                    backend.queueCash(description,amount.toDoubleOrNull()?:0.0)
                    description=""
                    amount=""
                    backend.syncCash()
                }
            },enabled=available&&description.isNotBlank()&&amount.matches(Regex("[0-9]+([.][0-9]{1,2})?")))
            backend.expenses.forEach{
                val entry=it.getJSONObject("command").getJSONObject("expense")
                AppText(entry.getString("date")+" · "+entry.getString("name")+" · KES "+entry.get("amount"))
            }
            if(backend.expenses.isNotEmpty())TextButton(onClick={backend.action{backend.syncCash()}},enabled=available){AppText("Retry pending expenses")}
        }
        result?.let { data->
            if(!data.optBoolean("factor"))FactorPanel(backend,false){result=backend.centre()}
            else AppText("Two-step verification is on")
            if(data.optBoolean("canAdmin"))TextButton(onClick={uri.openUri(BuildConfig.API_URL+"/admin")}){AppText("Open secure web administration ↗")}
            SurfaceCard {
                Eyebrow("Signed-in devices")
                data.records("devices").forEach{AppText(it.optString("device")+" · "+if(it.optBoolean("current"))"This session" else it.optString("updated").take(10))}
                TextButton(enabled=available,onClick={backend.action{backend.revokeOthers();result=backend.centre()}}){AppText("Sign out other devices")}
            }
            SurfaceCard {
                Eyebrow("Private support")
                AppText("Replies appear here. Leave out passwords, identity documents and payment details.")
                ToolSelect("Topic",topic,listOf("Support","Company","Identity","Recovery","Billing").map{it to it}){topic=it}
                OutlinedTextField(message,{message=it.take(1500)},label={AppText("How can we help?")})
                PrimaryButton("Send request",{send(json("action" to "ticket","topic" to topic,"message" to message))},enabled=available&&message.trim().length>=6)
                val cases=data.records("cases")
                cases.forEach{item->
                    HorizontalDivider()
                    val state=item.getString("state")
                    AppText(item.getString("topic")+" · "+state,style=MaterialTheme.typography.titleMedium)
                    AppText(item.getString("message"))
                    if(!item.isNull("reply"))AppText("Team · "+item.getString("reply"))
                    if(item.getString("topic")=="Deletion"&&state !in listOf("Cancelled","Resolved")){
                        if(state=="Open"){
                            OutlinedTextField(confirm,{confirm=it},label={AppText("Type DELETE")})
                            PrimaryButton("Confirm request",{send(json("action" to "confirm","confirmation" to confirm,"id" to item.getString("id")))},enabled=available&&confirm=="DELETE")
                        }
                        TextButton(enabled=available,onClick={send(json("action" to "cancel","id" to item.getString("id")))}){AppText("Cancel deletion")}
                    }
                }
                if(cases.none{it.getString("topic")=="Deletion"&&it.getString("state") !in listOf("Cancelled","Resolved")}){
                    AppText("Export records first. Deletion requires confirmation and a manual check of ownership and retention obligations.")
                    TextButton(onClick={send(json("action" to "deletion"))},enabled=available){AppText("Request account deletion",color=Coral)}
                }
            }
        }
        Row{
            TextButton(onClick={uri.openUri(BuildConfig.API_URL+"/privacy")}){AppText("Privacy")}
            TextButton(onClick={uri.openUri(BuildConfig.API_URL+"/terms")}){AppText("Terms")}
            TextButton(onClick={backend.action{backend.signOut()}}){AppText("Sign out")}
        }
    }
}
