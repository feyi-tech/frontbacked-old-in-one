import { collection, doc, limit, onSnapshot, orderBy, query, Timestamp, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useFrontbacked } from "use-frontbacked";


const usePaystackPendingDeposits = () => {
    const { user, db } = useFrontbacked()
    const [ balanceUpdating, setBalanceUpdating ] = useState<boolean>(true)
    const [ unconfirmedDepositsCount, setUnconfirmedDepositsCount ] = useState<number>(0);
    const [ balancePendingInUsd, setBalancePendingInUsd ] = useState<number>(0);

    const amountToNaira = (amount: number, currency: string): Promise<number> => {
        return new Promise((resolve, reject) => {
            resolve(amount)
            //resolve(amount / 100)
        })
    }

    useEffect(() => {
        if (!user || !db) {
            return;
        }

        const dataListRef = collection(db, "paystack_transactions")
    
        const uid = user.uid //"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2"//
        // Subscribe to the latest 50 dataList and order them by creation timestamp

        const now = Timestamp.now();
        const twentyFourHoursAgo = Timestamp.fromMillis(now.toMillis() - 24 * 60 * 60 * 1000);

        const fetchQuery = 
        query(
            dataListRef,
            where('uid', '==', user.uid),
            where('confirmation_state', '==', 0),
            where('createdAt', '>', twentyFourHoursAgo),
            orderBy('createdAt', 'desc'),
            limit(50)
        )
        const unsubscribe = onSnapshot(fetchQuery, async (snapshot) => {
            var totalPending = 0;
            await snapshot.forEach(async (doc) => {
                const { amount, currency } = doc.data()
                const amountInNaira = await amountToNaira(amount, currency)
                totalPending += amountInNaira;
                console.log("usePaystackPendingDeposits.data.i: ", amount, currency, amountInNaira, totalPending, doc.data())
            });
            setUnconfirmedDepositsCount(snapshot.size);
            setBalancePendingInUsd(totalPending)
            console.log("usePaystackPendingDeposits.data: ", totalPending, snapshot.size)
        }, (error) => {
            console.log("usePaystackPendingDeposits.error: ", error)
            setBalanceUpdating(false);
        });

        return () => unsubscribe();
    }, [user, db])

    return {
        balanceUpdating, unconfirmedDepositsCount, balancePendingInUsd
    }
}

export default usePaystackPendingDeposits