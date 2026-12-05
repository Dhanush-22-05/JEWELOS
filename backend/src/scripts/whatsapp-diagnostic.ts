import path from 'node:path'
import dotenv from 'dotenv'

// Load backend .env explicitly
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const enabled = process.env.WHATSAPP_ENABLED !== 'false' && process.env.WHATSAPP_ENABLED !== '0'
const token = (
  process.env.WHATSAPP_ACCESS_TOKEN ||
  process.env.WHATSAPP_TOKEN ||
  process.env.META_WHATSAPP_TOKEN ||
  process.env.FB_WHATSAPP_TOKEN ||
  process.env.WHATSAPP_API_KEY ||
  ''
).trim()

const phoneId = (
  process.env.WHATSAPP_PHONE_NUMBER_ID ||
  process.env.WHATSAPP_PHONE_ID ||
  process.env.META_PHONE_ID ||
  process.env.WHATSAPP_NUMBER_ID ||
  ''
).trim()

const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v19.0').trim()
const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim()

console.log('====================================================')
console.log('      JEWELOS WHATSAPP CONFIGURATION DIAGNOSTIC     ')
console.log('====================================================')
console.log('WhatsApp Enabled:        ', enabled)
console.log('Provider:                ', 'Meta WhatsApp Cloud API')
console.log('Phone Number ID:         ', phoneId || 'NOT_SET')
console.log('Access Token Configured: ', Boolean(token))
console.log('Access Token Length:     ', token.length)
console.log('API Version:             ', apiVersion)
console.log('Configured Template Name:', templateName || 'NOT_SET (defaults to free-form text or hello_world)')
console.log('====================================================')

async function run() {
  if (!token || !phoneId) {
    console.log('\nDIAGNOSTIC STATUS: BLOCKED BY CONFIGURATION (Missing Phone ID or Access Token in .env)')
    return
  }

  // Check 1: Query the sender phone number object on Graph API
  console.log('\nChecking Meta Phone Number ID registration status...')
  try {
    const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    const data = await res.json() as any
    if (!res.ok) {
      console.log('>>> Phone ID Lookup FAILED:')
      console.log('    HTTP Status: ', res.status)
      console.log('    Error Code:  ', data?.error?.code)
      console.log('    Subcode:     ', data?.error?.error_subcode)
      console.log('    Type:        ', data?.error?.type)
      console.log('    Message:     ', data?.error?.message)
      console.log('    fbtrace_id:  ', data?.error?.fbtrace_id)
    } else {
      console.log('>>> Phone ID Lookup SUCCESS:')
      console.log('    Display Phone Number: ', data?.display_phone_number || 'N/A')
      console.log('    Verified Name:        ', data?.verified_name || 'N/A')
      console.log('    Quality Rating:       ', data?.quality_rating || 'N/A')
      console.log('    Code Verification:    ', data?.code_verification_status || 'N/A')
    }
  } catch (err: any) {
    console.log('>>> Network error connecting to Graph API:', err.message)
  }

  // Check 2: Check available message templates
  console.log('\nChecking Meta message templates in WABA...')
  try {
    const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/message_templates`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    const data = await res.json() as any
    if (!res.ok) {
      console.log('>>> Template Lookup Response:')
      console.log('    HTTP Status: ', res.status)
      console.log('    Error Code:  ', data?.error?.code)
      console.log('    Message:     ', data?.error?.message)
    } else {
      const templates = data?.data || []
      console.log(`>>> Templates found: ${templates.length}`)
      for (const t of templates.slice(0, 10)) {
        console.log(`    - ${t.name} (${t.language}) [Status: ${t.status}, Category: ${t.category}]`)
      }
    }
  } catch (err: any) {
    console.log('>>> Network error checking templates:', err.message)
  }
}

run().catch((e) => {
  console.error('Diagnostic error:', e.message)
})

