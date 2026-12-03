export const messages = [
  ['Ama Mensah', 'Ridge Clinic equipment request', 'Could you confirm availability for the examination couches and send over a proforma?', '14:29', true, true],
  ['Procurement', 'Tender schedule for Friday', 'The revised equipment schedule is ready for your review before Friday’s submission.', '13:03', true],
  ['Kofi Boateng', 'Delivery confirmation · TS-1042', 'Our receiving team has confirmed the delivery window for tomorrow morning.', '11:38', true],
  ['Accounts', 'December payment reconciliation', 'I’ve matched the latest deposits to the sales records. Please review the outstanding items.', '10:42', true, true],
  ['Marina Mail', 'Your Trans-SAS mailbox is ready', 'Your mailbox is ready to use. You can now send and receive company email.', '09:16', false],
  ['Elsie Owusu', 'Updated product photos', 'I’ve selected the new photos for the public catalogue. Let me know which one you prefer.', 'Yesterday', false, true],
  ['Sales Team', 'Quote follow-ups for this week', 'Here are the open requests we discussed at the morning meeting.', 'Yesterday', false],
  ['Daniel Osei', 'Service visit · Korle Bu', 'The technician can make the Tuesday slot. Could you confirm the contact on site?', 'Yesterday', false],
  ['Warehouse', 'Stock arrival and inspection', 'The new shipment is in. We’re checking the cartons against the supplier list.', '30 Nov', false],
  ['Front Desk', 'Visitor schedule for Monday', 'Please see the updated appointments for the showroom.', '30 Nov', false],
  ['Nana Addo', 'Re: Equipment servicing', 'Thanks for the information. We’ll get back to you with the unit serial numbers.', '27 Nov', false],
  ['Trans-SAS Admin', 'Staff meeting notes', 'The meeting notes are ready. Please check the action items assigned to your team.', '27 Nov', false],
].map(([sender, subject, body, date, unread, starred], id) => ({
  id, sender, subject, body, date, unread, starred: Boolean(starred), folder: 'inbox',
  address: sender.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.test',
}));
