# Implementation Plan

- [x] 1. Complete and verify conversation-state service lead methods





  - Verify all lead management methods are complete (not truncated)
  - Ensure helper methods (extractNameFromMessage, isValidName, formatName) are fully implemented
  - Add JSDoc comments to all lead management methods
  - _Requirements: 1.1, 1.2, 1.3_

- [ ]* 1.1 Write property test for lead data round-trip
  - **Property 1: Lead data round-trip consistency**
  - **Validates: Requirements 1.2**

- [ ]* 1.2 Write property test for name extraction
  - **Property 2: Name extraction handles varied message formats**
  - **Validates: Requirements 2.1**

- [x] 2. Verify database schema and remove unused resources





  - Confirm serverless.yml only defines Conversations table
  - Search codebase for any references to "Leads" table
  - Remove any unused table definitions or references
  - _Requirements: 1.2_

- [-] 3. Implement business inquiry tracking tests



  - Verify addBusinessInquiry method works correctly
  - Test inquiry array appending and timestamp generation
  - _Requirements: 2.2_

- [ ]* 3.1 Write property test for business inquiry ordering
  - **Property 3: Business inquiries preserve order and timestamps**
  - **Validates: Requirements 2.2**

- [ ] 4. Implement conversion opportunity tracking tests
  - Verify trackConversionOpportunity method works correctly
  - Test opportunity array appending with all fields preserved
  - _Requirements: 2.3_

- [ ]* 4.1 Write property test for conversion opportunity storage
  - **Property 4: Conversion opportunities are stored correctly**
  - **Validates: Requirements 2.3**

- [ ] 5. Implement lead status update tests
  - Verify updateLeadStatus method works correctly
  - Test that status updates don't affect other profile fields
  - _Requirements: 2.4_

- [ ]* 5.1 Write property test for status update isolation
  - **Property 5: Lead status updates preserve other profile data**
  - **Validates: Requirements 2.4**

- [ ] 6. Integration testing and verification
  - Test complete lead capture flow (new user → name extraction → profile update)
  - Test lead tracking flow (inquiry → opportunity → status update)
  - Verify getLeadStats returns correct aggregations
  - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.4_

- [ ] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
