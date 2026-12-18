package com.biashara.app.data

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToLong

internal val splitPaymentMethods = listOf(
    "M-Pesa" to "mpesa", "Cash" to "cash", "Card" to "card", "Bank transfer" to "bank",
)

internal fun purchaseUnitCostMinor(store: DemoStore, supplier: JSONObject?, productId: Int): Long {
    val quote = supplier?.optJSONObject("quotes")?.optDouble(productId.toString(), Double.NaN)
    val product = store.liveState.records("products").firstOrNull { it.optInt("id") == productId }
    val cost = quote?.takeIf { it.isFinite() } ?: product?.optDouble("cost", 0.0) ?: 0.0
    return (cost * 100).roundToLong()
}

/** Converts native form strings to the same strictly validated commands used by the website. */
fun nativeCommand(action:String,v:Map<String,String>,store:DemoStore):JSONObject {
    val result=json("type" to action)
    fun text(key:String,target:String=key,default:String=""){result.put(target,v[key]?:default)}
    fun number(key:String,target:String=key,default:Int=0){result.put(target,v[key]?.toIntOrNull()?:default)}
    fun amount(key:String,target:String=key){result.put(target,parseMinor(v[key]?:"0"))}
    fun id(){number("id")}
    when(action){
        "branch"->text("branch","id","main")
        "addBranch"->{text("name");text("location")}
        "cart"->{number("product","id");number("quantity")}
        "basket"->{v.keys.forEach {key->when(key){"redeem"->number(key);"discount"->if((v["discountKind"]?:store.operations.state.optString("discountKind"))=="fixed")amount(key)else number(key);else->text(key)}}}
        "hold"->text("name",default="A sale for later")
        "resume","discard","convertDocument","issueDocument","payDocument","refreshCount","receiveTransfer","dispatchTransfer","cancelTransfer"->id()
        "orderPaid" -> {
            id()
            if (!v["received"].isNullOrBlank()) amount("received")
            val method = v["method"] ?: "Cash"
            result.put("method", method)
            if (method != "Cash") {
                val reference = v["reference"].orEmpty().trim()
                require(Regex("[A-Za-z0-9][A-Za-z0-9 ._/-]{1,79}").matches(reference)) {
                    "Enter the transaction reference shown on your payment confirmation."
                }
                result.put("reference", reference)
            }
        }
        "invoicePayment"->{id();amount("amount");text("method")}
        "cancelInvoice"->{id();text("reason");result.put("confirmedRefund",v["returned"]=="true")}
        "checkout"->{
            val total=store.operations.price().optLong("total")
            val payments = if (v["split"] == "true") {
                splitPaymentMethods.map { (method, key) ->
                    json("method" to method, "amount" to parseMinor(v[key] ?: "0"))
                }.also { parts ->
                    require(parts.sumOf { it.getLong("amount") } == total) {
                        "Payment portions must equal the exact amount due."
                    }
                }
            } else listOf(json("method" to (v["method"] ?: "Cash"), "amount" to total))
            result.put("payments",JSONArray(payments))
        }
        "promotion"->{text("name");number("percent");text("ends");result.put("productId",v["product"]?.toIntOrNull()?.takeIf{it>0}?:JSONObject.NULL)}
        "return"->{id();number("product","productId");number("quantity");result.put("restock",v["restock"]!="false");text("reason")}
        "document"->{text("kind",default="Quotation");text("due",default=todayLocal())}
        "openRegister","cashEntry","closeRegister","rewardRate"->{amount("amount");if(action=="cashEntry"){text("label");if(v["direction"]=="Out")result.put("amount",-result.getLong("amount"))}}
        "startCount"->text("name")
        "count"->{id();number("product","productId");number("quantity")}
        "finaliseCount"->{id();text("reason")}
        "batch"->{number("product","productId");number("quantity");text("code");text("expires")}
        "writeOff"->{id();text("reason")}
        "variant"->{number("parent","parentId");text("name");text("size");text("sku");amount("price");number("stock")}
        "bundle"->{text("name");amount("price");val obj=JSONObject(v["components"]?:"{}");result.put("components",JSONArray(obj.keys().asSequence().map{k->json("productId" to k.toInt(),"quantity" to obj.getInt(k))}.toList()))}
        "barcode"->{number("product","id",v["id"]?.toIntOrNull()?:0);text("code")}
        "transfer"->{number("product","productId");number("quantity");text("to")}
        "shop"->{v.forEach{(k,value)->when(k){"published"->result.put(k,value=="true");"fee"->amount(k);"hidden"->result.put(k,JSONArray(value));else->text(k)}}}
        "placeOrder"->{text("customer");text("address");result.put("cart",store.operations.state.objectAt("shopCart"))}
        "orderStatus"->{id();text("status")}
        "pack"->{id();number("product","productId")}
        "preferences"->{v.forEach{(k,value)->if(k=="textSize")result.put(k,value.toInt())else result.put(k,value)}}
        "receivePurchaseOrder"->{result.put("type","receiveOrder");id()}
        "purchaseOrder"->{
            val supplier = store.liveState.records("suppliers").firstOrNull { it.optString("name") == v["supplier"] }
            result.put("type", "createOrder")
            text("supplier")
            result.put("deliveryFee", parseMinor(v["fee"] ?: "0") / 100.0)
            val items = store.operations.state.ints("compareCart").filterValues { it > 0 }.map { (id, quantity) ->
                json("productId" to id, "quantity" to quantity, "cost" to purchaseUnitCostMinor(store, supplier, id) / 100.0)
            }
            result.put("items", JSONArray(items))
        }
        "clearCart"->Unit
        else->error("This action is not connected yet. No business records were changed.")
    }
    return result
}
