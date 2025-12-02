/**
 * Test script for SNS notifications
 * Tests different notification scenarios that the WhatsApp bot would send
 */

const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');

const snsClient = new SNSClient({ region: 'us-east-1' });
const topicArn = 'arn:aws:sns:us-east-1:980874804229:sunshadesshuttersuk-whatsapp-notifications';

async function testSNSNotifications() {
  console.log('🧪 Testing SNS Notifications for WhatsApp RAG Integration...\n');

  const testScenarios = [
    {
      name: 'High Priority Lead',
      subject: '🔥 High Priority Lead - WhatsApp Bot',
      message: `
🚨 HIGH PRIORITY LEAD DETECTED

Customer: John Smith
Phone: +1-555-0123
Conversation Summary: Customer is ready to purchase shutters for 3 windows. Asking about pricing and installation timeline.

Key Signals:
• Ready to buy: "I want to move forward with this"
• Urgency: "Need this done before Christmas"
• Budget confirmed: "Price is not an issue"

Recommended Action: Call back within 1 hour
Lead Score: 95/100

View conversation: https://console.aws.amazon.com/dynamodb/
      `.trim()
    },
    {
      name: 'Callback Request',
      subject: '📞 Callback Request - WhatsApp Bot',
      message: `
📞 CALLBACK REQUEST RECEIVED

Customer: Sarah Johnson
Phone: +1-555-0456
Preferred Time: Tomorrow between 2-4 PM
Topic: Pricing for outdoor shutters
Urgency: Medium

Customer Message: "Can someone call me tomorrow afternoon to discuss pricing for shutters for my patio? I'm comparing quotes from different companies."

Lead Status: Qualified
Conversation Length: 8 messages

Action Required: Schedule callback for tomorrow 2-4 PM
      `.trim()
    },
    {
      name: 'Appointment Booking',
      subject: '📅 Appointment Booked - WhatsApp Bot',
      message: `
📅 APPOINTMENT BOOKING CONFIRMED

Customer: Mike Davis
Phone: +1-555-0789
Service: Home consultation
Date: Friday, November 22, 2024
Time: 10:00 AM

Customer Details:
• Property: 2-story house, 8 windows
• Interest: Interior shutters for living room and bedrooms
• Timeline: Flexible, wants quality work
• Budget: $5,000-$8,000 range

Preparation Notes:
• Bring samples of wood finishes
• Measure all windows in living areas
• Discuss maintenance requirements

Confirmation ID: APPT-20241122-001
      `.trim()
    },
    {
      name: 'System Alert',
      subject: '⚠️ System Alert - WhatsApp Bot',
      message: `
⚠️ SYSTEM PERFORMANCE ALERT

Alert Type: High Error Rate
Service: WhatsApp Message Processing
Time: ${new Date().toISOString()}

Details:
• Error Rate: 15% (threshold: 10%)
• Failed Messages: 12 in last hour
• Primary Error: WhatsApp API rate limiting

Impact:
• Some customer messages may be delayed
• Automatic responses affected
• Lead capture still functioning

Recommended Actions:
1. Check WhatsApp API token status
2. Review rate limiting configuration
3. Monitor for next 30 minutes

Dashboard: https://console.aws.amazon.com/cloudwatch/
      `.trim()
    },
    {
      name: 'Daily Summary',
      subject: '📊 Daily Summary - WhatsApp Bot',
      message: `
📊 DAILY PERFORMANCE SUMMARY
Date: ${new Date().toLocaleDateString()}

📈 CONVERSATION METRICS
• Total Conversations: 47
• New Leads: 12
• Qualified Leads: 8
• High Priority: 3
• Callback Requests: 5
• Appointments Booked: 2

🎯 CONVERSION RATES
• Lead Capture Rate: 85%
• Qualification Rate: 67%
• Callback Conversion: 40%
• Appointment Booking: 17%

🔥 TOP PERFORMING TOPICS
1. Outdoor shutters (18 inquiries)
2. Interior plantation shutters (15 inquiries)
3. Pricing and quotes (12 inquiries)

⚡ SYSTEM PERFORMANCE
• Average Response Time: 1.2s
• Success Rate: 98.5%
• Bedrock API Calls: 156
• Cost Today: $3.47

📞 PENDING ACTIONS
• 3 callbacks scheduled for tomorrow
• 2 appointments this week
• 1 high-priority lead needs immediate attention

View detailed analytics: https://console.aws.amazon.com/dynamodb/
      `.trim()
    }
  ];

  for (let i = 0; i < testScenarios.length; i++) {
    const scenario = testScenarios[i];
    
    try {
      console.log(`📤 Sending: ${scenario.name}...`);
      
      const command = new PublishCommand({
        TopicArn: topicArn,
        Subject: scenario.subject,
        Message: scenario.message
      });

      const result = await snsClient.send(command);
      
      console.log(`✅ Success: ${scenario.name}`);
      console.log(`   Message ID: ${result.MessageId}`);
      console.log(`   Subject: ${scenario.subject}`);
      console.log('');
      
      // Add delay between messages to avoid rate limiting
      if (i < testScenarios.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      
    } catch (error) {
      console.error(`❌ Failed: ${scenario.name}`);
      console.error(`   Error: ${error.message}`);
      console.log('');
    }
  }

  console.log('🎉 SNS Notification Testing Complete!');
  console.log('');
  console.log('📧 Check your email (asharanees@gmail.com) for the test notifications.');
  console.log('💡 Note: If you don\'t receive emails, check:');
  console.log('   1. Email subscription confirmation (check spam folder)');
  console.log('   2. SNS topic subscription status');
  console.log('   3. Email delivery preferences');
}

// Run the test
testSNSNotifications().catch(console.error);