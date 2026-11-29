// Isolated browser QA, using a local demo Auth emulator only.
import {auth,firebaseApp,db,storage,independentSession} from '../../src/firebase';
import {connectAuthEmulator,signInWithEmailAndPassword,signOut} from 'firebase/auth';
connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
(window as unknown as {qa:unknown}).qa={mode:independentSession,sharedApp:auth.app===firebaseApp&&db.app===firebaseApp&&storage.app===firebaseApp,ready:()=>auth.authStateReady(),user:()=>auth.currentUser?.email||null,login:(email:string)=>signInWithEmailAndPassword(auth,email,'fixture-password-123'),logout:()=>signOut(auth)};
