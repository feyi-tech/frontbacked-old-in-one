import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useFrontbacked } from "use-frontbacked";

const useWemaPaymentDetector = (payment_reference?: string | null) => {
  const { db, user } = useFrontbacked();
  const [paymentConfirmed, setPaymentConfirmed] = useState<boolean>(false);
  const [checking, setChecking] = useState<boolean>(!!payment_reference);

  useEffect(() => {
    if (!user || !db || !payment_reference) return;

    const q = query(
      collection(db, "paystack_transactions"),
      where("uid", "==", user.uid),
      where("payment_reference", "==", payment_reference)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      console.log("useWemaPaymentDetector: checking payment_reference", payment_reference);

      if (!snapshot.empty) {
        const data = snapshot.docs[0].data(); // assuming only one match is expected
        console.log("useWemaPaymentDetector: found", data);
        setPaymentConfirmed(data.confirmation_state === 2);
      } else {
        setPaymentConfirmed(false);
      }

      setChecking(false);
    }, (error) => {
      console.error("Error checking payment:", error?.message);
      setChecking(false);
    });

    return () => unsubscribe();
  }, [user, db, payment_reference]);

  return {
    checking,
    paymentConfirmed
  };
};

export default useWemaPaymentDetector;