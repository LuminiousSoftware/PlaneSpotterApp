const url=new URL(process.env.TEST_DATABASE_URL || 'postgresql://invalid')
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!url.pathname.startsWith('/airtest')) throw new Error('Provide a disposable local TEST_DATABASE_URL named airtest…')
export default url.href
