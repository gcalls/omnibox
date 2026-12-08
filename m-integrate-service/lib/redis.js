const redis = require("redis")
import { storage_url, passwordRedis } from '../config/redis';
import Promise from 'bluebird';

Promise.promisifyAll(redis)
//let redisClient = redis.createClient(storage_url, {password: passwordRedis})
let redisClient = redis.createClient({ url: storage_url, password: passwordRedis })//update params connect redis

redisClient.connect();

module.exports = {

    getTokenRedis : async (name)=>{        
        return await redisClient.get(name)        
    },
      
    setTokenRedis : (name, token)=>{    
        redisClient.set(name, token)
    }
}