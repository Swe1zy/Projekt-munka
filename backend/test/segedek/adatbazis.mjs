import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let szerver;

// Memóriában futó, eldobható MongoDB tesztfájlonként.
export const adatbazisInditas = async () => {
    szerver = await MongoMemoryServer.create();
    await mongoose.connect(szerver.getUri());
    // Az egyedi indexek (pl. e-mail) a tesztek előtt elkészülnek.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
};

export const adatbazisUrites = async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((gyujtemeny) => gyujtemeny.deleteMany({})));
};

export const adatbazisLeallitas = async () => {
    // A háttérben futó értesítések (e-mail, készletriasztás) befejeződhessenek.
    await new Promise((resolve) => { setTimeout(resolve, 200); });
    await mongoose.disconnect();
    await szerver?.stop();
};
