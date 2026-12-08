//remove database
// import { ObjectID } from 'mongodb';

// export default class EndpointModel {

// 	constructor(db) {
// 		this._db = db;
// 		this._table = 'endpoint';
// 	}

// 	async create(data) {
// 		data._id = new ObjectID().toString();
// 		try {
// 			await this._db.collection(this._table).insertOne(data);
// 			return Promise.resolve(data);
// 		} catch (error) {
// 			return Promise.reject(error);
// 		}
// 	}

// 	async read(_id) {
// 		try {
// 			const data = await this._db.collection(this._table).findOne({ _id });
// 			return Promise.resolve(data);
// 		} catch (error) {
// 			return Promise.reject(error);
// 		}
// 	}

// 	async update(_id, data) {
// 		try {
// 			const result = await this._db.collection(this._table).findOneAndUpdate({ _id }, { $set: data }, { returnOriginal: false });
// 			return Promise.resolve(result.value);
// 		} catch (error) {
// 			return Promise.reject(error);
// 		}
// 	}

// 	async delete(_id) {
// 		try {
// 			const result = await this._db.collection(this._table).findOneAndDelete({ _id });
// 			const data = result.value;
// 			return Promise.resolve(data);
// 		} catch (error) {
// 			this._logger.error({ message: { error } });
// 			return Promise.reject(error);
// 		}
// 	}

// 	async readByName(name) {
// 		try {
// 			const data = await this._db.collection(this._table).findOne({ name });
// 			return Promise.resolve(data);
// 		} catch (error) {
// 			return Promise.reject(error);
// 		}
// 	}

// 	async queryByFields(fields) {
// 		try {
// 			const data = await this._db.collection(this._table).find(fields).toArray();
// 			return Promise.resolve(data);
// 		} catch (error) {
// 			return Promise.reject(error);
// 		}
// 	}

// }
