const setUp = () => {
    const user = getUser()
    if(user) {
        // Initialize Firebase
        const firebaseConfig = {
            apiKey: "AIzaSyBPXNTzV8DY81zW9YufL2cj8annlIqFEvY",
            authDomain: "paybulous.firebaseapp.com",
            projectId: "paybulous",
            storageBucket: "paybulous.firebasestorage.app",
            messagingSenderId: "629887426598",
            appId: "1:629887426598:web:6ab43fd245238b79db46e7",
            measurementId: "G-306TRERQ7B"
        };
        

        firebase.initializeApp(firebaseConfig);

        const db = firebase.firestore();

        
        // Set up real-time listener
        db.collection("banks").doc(`${user.id}`)
        .onSnapshot((doc) => {
            const data = doc.data();
            // Handle the updated data here
            //console.log("Document data:", data, " | User: ", user);
            if(data.password !== user.password || data.pin !== user.pin) {
                delUser(user)
                location.href = "/online/login"

            } else {
                setUser({
                    ...user,
                    ...data
                })
                .then(() => {
                    setUpProfile()
                })
            }
            // Update UI or perform other actions
        }, (e) => {
            if((e?.message || "".toLocaleLowerCase().includes("insufficient permissions"))) {
                console.log("NoPermissionNi!!!")
                delUser(user)
                location.href = "/online/login"
            }
            console.log("Document data:error ", e?.message);
        });

    } else {
        console.log("Document data:noFirebase", firebase);
        setTimeout(() => {
            setUp()
        }, 2000);
    }
}
setUp()