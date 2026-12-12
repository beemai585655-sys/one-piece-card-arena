# ONE PIECE CARD ARENA 3D — online prototype

## Run
1. Install Node.js 18+
2. In this folder run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000`

## Online multiplayer and trading
The Socket.IO server supports real connected players in a room. The trading flow supports:
- player-to-player offers
- recipient rejection or cancellation by proposer
- recipient adds requested cards as a counter-offer
- both parties must confirm the final terms
- server validates both inventories and transfers cards atomically on successful confirmation
- disconnect cancels pending offers

Important prototype limitations:
- Inventory currently synchronizes to the server when joining a room, but there is no permanent account/database. Do not treat local browser saves as secure ownership or use valuable items/money.
- Server memory is temporary; restart loses rooms/offers/player inventory.
- This is a lobby and trading prototype, not a full competitive One Piece TCG rules engine.
- Deploy to a public Node.js host that supports WebSockets and HTTPS for worldwide access. This ZIP itself is not a public hosted game URL.
- Card art and trademarks belong to their respective rights holders. Verify permission before distributing official art.
- Card set data is a small OP-18 sample; pack simulation is unofficial.
