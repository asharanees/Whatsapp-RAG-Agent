/**
 * Script to check CloudWatch logs for duplicate message investigation
 * 
 * Usage: node scripts/check-cloudwatch-logs.js
 */

const { CloudWatchLogsClient, FilterLogEventsCommand } = require('@aws-sdk/client-cloudwatch-logs');

const client = new CloudWatchLogsClient({ region: 'us-east-1' });

async function checkLogs() {
  const logGroupName = '/aws/lambda/sunshadesshuttersuk-whatsapp-rag-dev-webhook';
  
  // Time range: last 2 hours
  const endTime = Date.now();
  const startTime = endTime - (2 * 60 * 60 * 1000);
  
  console.log('Checking CloudWatch logs for duplicate message patterns...\n');
  console.log(`Log Group: ${logGroupName}`);
  console.log(`Time Range: ${new Date(startTime).toISOString()} to ${new Date(endTime).toISOString()}\n`);
  
  try {
    // Search for "What are your services" messages
    const params = {
      logGroupName,
      startTime,
      endTime,
      filterPattern: '"What are your services"',
      limit: 100
    };
    
    const command = new FilterLogEventsCommand(params);
    const response = await client.send(command);
    
    console.log(`Found ${response.events?.length || 0} log events\n`);
    
    if (response.events && response.events.length > 0) {
      response.events.forEach((event, index) => {
        console.log(`\n--- Event ${index + 1} ---`);
        console.log(`Timestamp: ${new Date(event.timestamp).toISOString()}`);
        console.log(`Message: ${event.message}`);
      });
    }
    
    // Also search for message processing patterns
    console.log('\n\n=== Checking for message processing patterns ===\n');
    
    const processingParams = {
      logGroupName,
      startTime,
      endTime,
      filterPattern: '"Starting message processing pipeline"',
      limit: 50
    };
    
    const processingCommand = new FilterLogEventsCommand(processingParams);
    const processingResponse = await client.send(processingCommand);
    
    console.log(`Found ${processingResponse.events?.length || 0} message processing events\n`);
    
    if (processingResponse.events && processingResponse.events.length > 0) {
      // Group by messageId to find duplicates
      const messageIds = {};
      
      processingResponse.events.forEach(event => {
        try {
          const parsed = JSON.parse(event.message);
          const messageId = parsed.messageId;
          
          if (messageId) {
            if (!messageIds[messageId]) {
              messageIds[messageId] = [];
            }
            messageIds[messageId].push({
              timestamp: new Date(event.timestamp).toISOString(),
              from: parsed.from
            });
          }
        } catch (e) {
          // Skip non-JSON messages
        }
      });
      
      // Find duplicates
      console.log('\n=== Duplicate Message Processing ===\n');
      let foundDuplicates = false;
      
      Object.keys(messageIds).forEach(messageId => {
        if (messageIds[messageId].length > 1) {
          foundDuplicates = true;
          console.log(`Message ID: ${messageId}`);
          console.log(`Processed ${messageIds[messageId].length} times:`);
          messageIds[messageId].forEach((instance, i) => {
            console.log(`  ${i + 1}. ${instance.timestamp} - From: ${instance.from}`);
          });
          console.log('');
        }
      });
      
      if (!foundDuplicates) {
        console.log('No duplicate message processing detected.');
      }
    }
    
  } catch (error) {
    console.error('Error checking logs:', error.message);
    console.error('\nMake sure you have AWS credentials configured and permissions to access CloudWatch Logs.');
  }
}

checkLogs().catch(console.error);
