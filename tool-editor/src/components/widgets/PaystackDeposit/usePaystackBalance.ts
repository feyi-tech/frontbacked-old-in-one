import { collection, doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useFrontbacked } from "use-frontbacked";

const usePaystackBalance = () => {
    const { user, db } = useFrontbacked()
    const [ balanceInUsd, setBalance ] = useState<number>(0)
    const [ balanceUpdating, setBalanceUpdating ] = useState<boolean>(false)

    useEffect(() => {
        if (!user || !db) {
            return;
        }

        const unsubscribe = onSnapshot(doc(collection(db, "wallets"), user.uid), (snapshot) => {
            if (snapshot.exists()) {
                setBalance(snapshot.data().usd_balance)
                setBalanceUpdating(false);

            } else {
                setBalanceUpdating(false);
            }
        }, (error) => {
            setBalanceUpdating(false);
        });

        return () => unsubscribe();
    }, [user, db])

    return {
        balanceInUsd, balanceUpdating
    }
}

export default usePaystackBalance